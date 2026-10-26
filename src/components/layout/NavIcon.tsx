import {
  AppWindow, AudioLines, Bot, BookOpen, Box, Boxes, Brain, Briefcase,
  Building2, Calculator, CalendarRange, Camera, ChartNoAxesColumn, CircleUser,
  CircuitBoard, ClipboardCheck, Clapperboard, Compass, Container, Cpu, Database,
  FileArchive, FileBarChart, FileCheck2, FileText, FileType2, Figma, FlaskConical,
  Gavel, GitBranch, Github, Globe, IdCard, Image, Inbox, KeyRound,
  LayoutDashboard, LayoutTemplate,
  Library, Lightbulb, LifeBuoy, Link as LinkIcon, ListChecks, Map, Megaphone,
  MessageSquareCode, MonitorPlay, MousePointerClick, Network, NotebookPen,
  PackageCheck, Palette, Paperclip, Plug, Presentation, Radio, Rocket, Scale,
  ScrollText, Settings, Sheet, ShieldCheck, Smartphone, Target, TrendingUp,
  Trophy, Users, UsersRound, Video, Waves, Webhook,
} from 'lucide-react'

/**
 * Icons are referenced by name in data (nav config, artifact registry), so a new entry is
 * a data change. This map is the one place a name becomes a component.
 */
const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  AppWindow, AudioLines, Bot, BookOpen, Box, Boxes, Brain, Briefcase,
  Building2, Calculator, CalendarRange, Camera, ChartNoAxesColumn, CircleUser,
  CircuitBoard, ClipboardCheck, Clapperboard, Compass, Container, Cpu, Database,
  FileArchive, FileBarChart, FileCheck2, FileText, FileType2, Figma, FlaskConical,
  Gavel, GitBranch, Github, Globe, IdCard, Image, Inbox, KeyRound,
  LayoutDashboard, LayoutTemplate,
  Library, Lightbulb, LifeBuoy, Link: LinkIcon, ListChecks, Map, Megaphone,
  MessageSquareCode, MonitorPlay, MousePointerClick, Network, NotebookPen,
  PackageCheck, Palette, Paperclip, Plug, Presentation, Radio, Rocket, Scale,
  ScrollText, Settings, Sheet, ShieldCheck, Smartphone, Target, TrendingUp,
  Trophy, Users, UsersRound, Video, Waves, Webhook,
  // Artifact registry names that have no distinct Lucide equivalent.
  Apple: Smartphone,
  ThreeD: Boxes,
}

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Component = ICONS[name] ?? Paperclip
  return <Component className={className} />
}
