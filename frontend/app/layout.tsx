import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Radiology Image Viewer | UPenn Tissue Lab',
  description: 'Multi-modal medical image viewer supporting DICOM, NIfTI, and standard image formats',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
