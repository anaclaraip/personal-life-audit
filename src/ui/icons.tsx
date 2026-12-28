import {
  Baby, BookOpen, Briefcase, Brush, Camera, Car, Cat, Coffee, Coins, Compass, Dumbbell, Feather, Flower2, Gamepad2, Globe, GraduationCap, Hammer,
  Heart, Home, Languages, Leaf, Lightbulb, Moon, Mountain, Music, Palette, PartyPopper, Plane, Rocket, Scissors, Sparkles, Sprout, Star, Sun, Trees, Users, Utensils, Waves,
  type LucideIcon,
} from 'lucide-react'

export const UNIVERSE_ICONS: Record<string, LucideIcon> = {
  'graduation-cap': GraduationCap, leaf: Leaf, hammer: Hammer, briefcase: Briefcase, 'party-popper': PartyPopper, palette: Palette, coins: Coins,
  plane: Plane, home: Home, heart: Heart, moon: Moon, sparkles: Sparkles, star: Star, sun: Sun, rocket: Rocket, compass: Compass, globe: Globe,
  mountain: Mountain, waves: Waves, trees: Trees, sprout: Sprout, flower: Flower2, dumbbell: Dumbbell, utensils: Utensils, coffee: Coffee,
  'book-open': BookOpen, languages: Languages, lightbulb: Lightbulb, feather: Feather, brush: Brush, camera: Camera, music: Music, gamepad: Gamepad2,
  scissors: Scissors, users: Users, baby: Baby, cat: Cat, car: Car,
}

export function UniverseIcon({ name, size = 24 }: { name: string; size?: number }) {
  const Icon = UNIVERSE_ICONS[name] ?? Sparkles
  return <Icon size={size} strokeWidth={1.75} aria-hidden />
}
