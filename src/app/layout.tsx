import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono-face',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'T-Hub Challenges',
    template: '%s · T-Hub Challenges',
  },
  description:
    'The operating system for corporate hackathons and innovation challenges. Build anywhere. Submit everything. Evaluate in one place.',
  applicationName: 'T-Hub Challenges',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#06080c',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="bg-ink-950 text-ink-100 antialiased">{children}</body>
    </html>
  )
}
