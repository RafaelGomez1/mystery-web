import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  Clock,
  LibraryBig,
  Tv,
  Check,
  CircleHelp,
  Copy,
  FileText,
  Flag,
  Folder,
  Gavel,
  HatGlasses,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  MessageSquare,
  OctagonX,
  Pencil,
  Phone,
  Pin,
  RotateCw,
  Scan,
  Search,
  Shield,
  Smartphone,
  Trash2,
  TriangleAlert,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react'

type IconProps = { size?: number }

/** One icon family: Lucide outlines at the 1.75px stroke DESIGN.md prescribes. Decorative by default. */
function Draw({ glyph: Glyph, size = 24 }: IconProps & { glyph: LucideIcon }) {
  return <Glyph size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" />
}

export function IconKey(p: IconProps) {
  return <Draw glyph={KeyRound} {...p} />
}
export function IconAccuse(p: IconProps) {
  return <Draw glyph={Gavel} {...p} />
}
export function IconFolder(p: IconProps) {
  return <Draw glyph={Folder} {...p} />
}
export function IconMagnifier(p: IconProps) {
  return <Draw glyph={Search} {...p} />
}
export function IconPin(p: IconProps) {
  return <Draw glyph={Pin} {...p} />
}
export function IconPeople(p: IconProps) {
  return <Draw glyph={Users} {...p} />
}
export function IconPhone(p: IconProps) {
  return <Draw glyph={Phone} {...p} />
}
/** The inspector's police shield: Lucide's shield with a small solid star, which its own set does not have. */
export function IconInspector({ size = 24 }: IconProps) {
  return (
    <Shield size={size} strokeWidth={1.75} aria-hidden="true" focusable="false">
      <path
        d="m12 8.1 1.12 2.46 2.68.3-1.99 1.83.54 2.65L12 14l-2.35 1.34.54-2.65-1.99-1.83 2.68-.3z"
        fill="currentColor"
        strokeWidth={0.75}
      />
    </Shield>
  )
}
export function IconDetective(p: IconProps) {
  return <Draw glyph={HatGlasses} {...p} />
}
export function IconAlert(p: IconProps) {
  return <Draw glyph={TriangleAlert} {...p} />
}
export function IconSound(p: IconProps) {
  return <Draw glyph={Volume2} {...p} />
}
export function IconMute(p: IconProps) {
  return <Draw glyph={VolumeX} {...p} />
}
export function IconTrash(p: IconProps) {
  return <Draw glyph={Trash2} {...p} />
}
export function IconPencil(p: IconProps) {
  return <Draw glyph={Pencil} {...p} />
}
export function IconCopy(p: IconProps) {
  return <Draw glyph={Copy} {...p} />
}
export function IconCheck(p: IconProps) {
  return <Draw glyph={Check} {...p} />
}
export function IconRotate(p: IconProps) {
  return <Draw glyph={RotateCw} {...p} />
}
export function IconLogOut(p: IconProps) {
  return <Draw glyph={LogOut} {...p} />
}
export function IconClose(p: IconProps) {
  return <Draw glyph={X} {...p} />
}
export function IconZoomIn(p: IconProps) {
  return <Draw glyph={ZoomIn} {...p} />
}
export function IconZoomOut(p: IconProps) {
  return <Draw glyph={ZoomOut} {...p} />
}
/** The whole document in view. */
export function IconFit(p: IconProps) {
  return <Draw glyph={Scan} {...p} />
}
export function IconBack(p: IconProps) {
  return <Draw glyph={ArrowLeft} {...p} />
}
export function IconHelp(p: IconProps) {
  return <Draw glyph={CircleHelp} {...p} />
}
export function IconForward(p: IconProps) {
  return <Draw glyph={ArrowRight} {...p} />
}
export function IconFlag(p: IconProps) {
  return <Draw glyph={Flag} {...p} />
}
export function IconHintCard(p: IconProps) {
  return <Draw glyph={FileText} {...p} />
}
export function IconSmartphone(p: IconProps) {
  return <Draw glyph={Smartphone} {...p} />
}
export function IconLock(p: IconProps) {
  return <Draw glyph={Lock} {...p} />
}
export function IconChat(p: IconProps) {
  return <Draw glyph={MessageSquare} {...p} />
}
export function IconUser(p: IconProps) {
  return <Draw glyph={User} {...p} />
}
export function IconAbandon(p: IconProps) {
  return <Draw glyph={OctagonX} {...p} />
}

export const IconGoogle = ({ size = 20 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4.1 6.8-10.1 6.8-17.2z" />
    <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.7 2.2-7.7 2.2-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
)
export function IconPlus(p: IconProps) {
  return <Draw glyph={Plus} {...p} />
}
export function IconCatalogue(p: IconProps) {
  return <Draw glyph={LibraryBig} {...p} />
}
export function IconClock(p: IconProps) {
  return <Draw glyph={Clock} {...p} />
}
export function IconDifficulty(p: IconProps) {
  return <Draw glyph={ChartNoAxesColumnIncreasing} {...p} />
}
/**
 * The difficulty glyph as a meter: its three bars fill up to the case's level (`.fact-meter` in lead.css colours
 * them). A heavier stroke than the icon family so an empty bar still reads at 16px.
 */
export function IconDifficultyMeter({ size = 24 }: IconProps) {
  return <ChartNoAxesColumnIncreasing size={size} strokeWidth={2.5} className="fact-meter" aria-hidden="true" focusable="false" />
}
export function IconNext(p: IconProps) {
  return <Draw glyph={ChevronRight} {...p} />
}
export function IconScreen(p: IconProps) {
  return <Draw glyph={Tv} {...p} />
}
export function IconArchive(p: IconProps) {
  return <Draw glyph={Archive} {...p} />
}
