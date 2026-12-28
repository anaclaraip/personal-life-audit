import { ArrowLeft, Check, LayoutList, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { byOrder, useFileUrl, useRow, useRows } from '@/data/hooks'
import type { Universe } from '@/data/schema'
import { Button, Loading, Page, PageHeader, UniverseScope } from '@/ui/basics'
import { UniverseIcon } from '@/ui/icons'
import { BubbleArt } from '../bubble'
import { Sections } from '../sections/Sections'
import { UniverseEditor } from '../UniverseEditor'

export default function UniversePage() {
  const { id } = useParams()
  const universe = useRow('universes', id)
  if (universe === undefined) return <Page><Loading /></Page>
  if (universe === null) return <Page><PageHeader title="This universe is not here">It may have been deleted. If so, the trash in Settings can bring it back.</PageHeader><Link to="/" className="underline underline-offset-4">Back to the map</Link></Page>
  return <Space key={universe.id} universe={universe} />
}

function Space({ universe: u }: { universe: Universe }) {
  const sections = useRows('sections')?.filter((s) => s.universe_id === u.id).sort(byOrder)
  const [editing, setEditing] = useState(false), [customising, setCustomising] = useState(false)
  const cover = useFileUrl(u.cover_attachment_id)
  useEffect(() => { document.title = u.name; return () => { document.title = 'Personal Life Universe' } }, [u.name])
  return (
    <UniverseScope color={u.color} className="min-h-dvh">
      <header className="relative overflow-hidden bg-u text-u-ink">
        {cover && <img src={cover} alt="" className="h-44 w-full object-cover sm:h-64" />}
        <div className="relative mx-auto max-w-6xl px-4 pt-4 pb-9 sm:px-8 sm:pb-12">
          <span aria-hidden className="absolute -right-16 -bottom-40 size-80 overflow-hidden rounded-full sm:-bottom-48 sm:right-4 sm:size-96" style={{ background: 'rgb(255 255 255 / 0.16)' }}><BubbleArt pattern={u.pattern === 'plain' ? 'crescent' : u.pattern} /></span>
          <div className="relative">
            <Link to="/" className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 font-medium hover:underline"><ArrowLeft size={18} aria-hidden />All universes</Link>
            <div className="mt-6 flex items-center gap-4 sm:mt-10"><UniverseIcon name={u.icon} size={40} /><h1 className="min-w-0 font-display text-4xl leading-tight wrap-anywhere sm:text-6xl">{u.name}</h1></div>
            {u.description && <p className="mt-3 max-w-[60ch] text-lg whitespace-pre-line">{u.description}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button small look="outline" className="border-transparent!" icon={customising ? Check : LayoutList} onClick={() => setCustomising(!customising)}>{customising ? 'Done arranging' : 'Arrange sections'}</Button>
              <Button small look="outline" className="border-transparent!" icon={Pencil} onClick={() => setEditing(true)}>Edit universe</Button>
            </div>
          </div>
        </div>
      </header>
      <main className="anim-settle mx-auto max-w-6xl px-4 pt-9 pb-36 sm:px-8">{sections ? <Sections universe={u} sections={sections} customising={customising} /> : <Loading />}</main>
      {editing && <UniverseEditor universe={u} onClose={() => setEditing(false)} />}
    </UniverseScope>
  )
}
