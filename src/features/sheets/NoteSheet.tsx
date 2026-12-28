import { Bold, CheckSquare, Code, ExternalLink, Heading2, Underline, Italic, Link as LinkIcon, List, ListOrdered, Pin, Quote, Redo2, Shapes, Strikethrough, Undo2 } from 'lucide-react'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useRef, useState } from 'react'
import { useDraft } from '@/data/hooks'
import { update } from '@/data/repo'
import type { Note } from '@/data/schema'
import { INK } from '@/lib/color'
import { safeUrl } from '@/lib/url'
import { Button, cx, IconButton } from '@/ui/basics'
import { Dialog, Menu, MenuItem } from '@/ui/dialog'
import { AutoInput, ColorPicker, Field, TitleInput } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { convertNote, textDoc } from '../actions'
import { AiButton } from '../ai/AiDialog'
import { Attachments, attachAll, Block, Connections, Placement, SheetFooter, Tags } from '../parts'
import { useSheet } from '../sheet'

type Body = Pick<Note, 'content' | 'plain_text'>

export function NoteSheet({ note, onClose }: { note: Note; onClose: () => void }) {
  const { open } = useSheet()
  const save = (patch: Partial<Note>) => void update('notes', note.id, patch)
  const entity = { type: 'note', id: note.id } as const
  const link = safeUrl(note.url)
  const convert = async (to: 'task' | 'goal' | 'project') => {
    const id = await convertNote(note, to)
    toast(`Made a ${to} from this note. The note is still here, connected to it.`)
    open(to, id)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-1">
        <IconButton label={note.pinned ? 'Unpin' : 'Pin'} icon={Pin} active={note.pinned} onClick={() => save({ pinned: !note.pinned })} />
        <Menu align="left" trigger={(p) => <Button small look="ghost" icon={Shapes} {...p}>Turn into…</Button>}>
          {(['task', 'goal', 'project'] as const).map((t) => <MenuItem key={t} onClick={() => void convert(t)}>A {t}</MenuItem>)}
        </Menu>
        <AiButton small look="ghost" request={{ action: 'organise_note', note }}>Help me organise</AiButton>
      </div>
      <div className="mt-2 rounded-card p-5 shadow-card sm:p-7" style={note.color ? { background: note.color, color: INK } : { background: 'var(--surface)' }}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void attachAll([...e.dataTransfer.files], entity) } }}
        onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void attachAll([...e.clipboardData.files], entity) } }}>
        <div className={note.color ? '[&_.quiet]:text-inherit [&_.quiet:focus]:bg-white/40 [&_.quiet:hover]:bg-white/30 [&_::placeholder]:text-inherit' : ''}>
          <TitleInput value={note.title} onSave={(title) => save({ title })} placeholder="Title" />
        </div>
        {(note.kind === 'link' || note.url) && (
          <div className="my-3 flex items-center gap-2">
            <AutoInput label="Web address" maxLength={4000} value={note.url ?? ''} onSave={(url) => save({ url: url.trim() || null })} placeholder="https://" className="control bg-transparent text-inherit" />
            {link && <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 font-medium underline underline-offset-4"><ExternalLink size={17} aria-hidden />Visit</a>}
          </div>
        )}
        <RichText key={note.id} value={note} onSave={save} />
      </div>
      <Block title="Colour"><ColorPicker label="Note colour" soft allowNone value={note.color} onChange={(color) => save({ color })} /></Block>
      <Attachments entity={entity} />
      <Connections entity={entity} />
      <Block title="Where it lives">
        <Placement table="notes" row={note} onDimension={(dimension) => save({ dimension })} />
        <div className="mt-4"><Tags entity={entity} /></div>
      </Block>
      <SheetFooter entity={entity} what="Note" row={note} onClose={onClose} />
    </>
  )
}

export function RichText({ value, onSave }: { value: Body; onSave: (v: Body) => void }) {
  const { draft, change, flush } = useDraft<Body>(value, onSave, 700)
  const typing = useRef(false)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, protocols: ['mailto'], isAllowedUri: (url) => safeUrl(url) !== null, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } } }),
      TaskList, TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Write anything…' }),
    ],
    content: value.content ?? (value.plain_text ? textDoc(value.plain_text) : ''),
    editorProps: { attributes: { class: 'prose-note', 'aria-label': 'Note text', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor: e }) => { typing.current = true; change({ content: e.getJSON() as Note['content'], plain_text: e.getText({ blockSeparator: '\n' }).slice(0, 200_000) }) },
    onBlur: () => { typing.current = false; flush() },
  })
  // Text changed on another device while this note was open and untouched here.
  useEffect(() => {
    if (!editor || typing.current || editor.isFocused || !draft.content) return
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(draft.content)) editor.commands.setContent(draft.content, { emitUpdate: false })
  }, [editor, draft])
  if (!editor) return null
  return (
    <>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState<string | null>(null)
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: e.isActive('bold'), italic: e.isActive('italic'), strike: e.isActive('strike'), h: e.isActive('heading'), ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), task: e.isActive('taskList'), quote: e.isActive('blockquote'), code: e.isActive('code'), u: e.isActive('underline'), link: e.isActive('link'), undo: e.can().undo(), redo: e.can().redo() }),
  })
  const run = () => editor.chain().focus()
  const tools = [
    ['Bold', Bold, on.bold, () => run().toggleBold().run()], ['Italic', Italic, on.italic, () => run().toggleItalic().run()],
    ['Underline', Underline, on.u, () => run().toggleUnderline().run()], ['Strikethrough', Strikethrough, on.strike, () => run().toggleStrike().run()],
    ['Heading', Heading2, on.h, () => run().toggleHeading({ level: 2 }).run()], ['Checklist', CheckSquare, on.task, () => run().toggleTaskList().run()],
    ['Bulleted list', List, on.ul, () => run().toggleBulletList().run()], ['Numbered list', ListOrdered, on.ol, () => run().toggleOrderedList().run()],
    ['Quote', Quote, on.quote, () => run().toggleBlockquote().run()], ['Code', Code, on.code, () => run().toggleCode().run()],
    ['Link', LinkIcon, on.link, () => setLinking((editor.getAttributes('link').href as string | undefined) ?? '')],
  ] as const
  return (
    <div role="toolbar" aria-label="Formatting" className="-mx-2 my-2 flex flex-wrap" onMouseDown={(e) => e.preventDefault()}>
      {tools.map(([label, Icon, active, fn]) => <IconButton key={label} label={label} icon={Icon} active={active} onClick={fn} className={cx('size-9! hover:bg-black/10', active && 'bg-black/10!')} size={17} />)}
      <IconButton label="Undo" icon={Undo2} disabled={!on.undo} onClick={() => run().undo().run()} className="size-9! hover:bg-black/10" size={17} />
      <IconButton label="Redo" icon={Redo2} disabled={!on.redo} onClick={() => run().redo().run()} className="size-9! hover:bg-black/10" size={17} />
      {linking !== null && <LinkDialog initial={linking} onClose={() => setLinking(null)} onSave={(href) => {
        if (!href) run().extendMarkRange('link').unsetLink().run()
        else if (editor.state.selection.empty && !editor.isActive('link')) run().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
        else run().extendMarkRange('link').setLink({ href }).run()
      }} />}
    </div>
  )
}

function LinkDialog({ initial, onSave, onClose }: { initial: string; onSave: (href: string | null) => void; onClose: () => void }) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')
  return (
    <Dialog title="Link" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); const href = safeUrl(text); if (!href) return setError('That does not look like a web address.'); onSave(href); onClose() }}>
        <Field label="Web address" error={error}>{(id) => <input id={id} autoFocus value={text} onChange={(e) => { setText(e.target.value); setError('') }} placeholder="example.com" className="control" />}</Field>
        <div className="mt-5 flex justify-end gap-2">
          {initial && <Button look="danger" onClick={() => { onSave(null); onClose() }}>Remove link</Button>}
          <Button type="submit" look="solid">Save link</Button>
        </div>
      </form>
    </Dialog>
  )
}
