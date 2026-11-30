import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Poppins } from 'next/font/google'
import './globals.css'

// Poppins is t-hub.co's typeface; the product matches it.
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
})

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono-face',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'T-Hub Innovation Challenges',
    template: '%s · T-Hub Innovation Challenges',
  },
  description:
    'The operating system for corporate hackathons and innovation challenges. Build anywhere. Submit everything. Evaluate in one place.',
  applicationName: 'T-Hub Innovation Challenges',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#06080c',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${poppins.variable} ${mono.variable}`}>
      <body className="bg-ink-950 text-ink-100 antialiased">{children}</body>
    </html>
  )
}
