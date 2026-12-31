import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Inter, JetBrains_Mono, Playfair_Display, Source_Serif_4 } from 'next/font/google'
import './globals.css'
import Providers from '@/components/Providers'
import ThemeToggle from '@/components/ThemeToggle'

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '600', '700', '900'],
  style: ['normal', 'italic'],
  variable: '--font-playfair-display',
  display: 'swap',
})

const sourceSerif4 = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-source-serif-4',
  display: 'swap',
})

const fontVariables = [
  inter.variable,
  jetbrainsMono.variable,
  playfairDisplay.variable,
  sourceSerif4.variable,
].join(' ')

export const metadata: Metadata = {
  title: {
    default: 'Form',
    template: '%s | Form',
  },
  description: 'Platform pengelolaan formulir publik, kiriman, dan dashboard admin Form.',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/icon.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/manifest.json',
}

const themeScript = `(() => {
  try {
    const storageKey = 'isian-theme'
    const storedTheme = window.localStorage.getItem(storageKey)
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const theme = storedTheme === 'dark' || storedTheme === 'light'
      ? storedTheme
      : (systemPrefersDark ? 'dark' : 'light')

    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  } catch {}
})()`

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined

  return (
    <html lang="id" className={fontVariables} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
        <Providers>{children}</Providers>
        <ThemeToggle />
      </body>
    </html>
  )
}
