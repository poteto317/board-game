import type { Metadata, Viewport } from 'next'
import './globals.css'
export const metadata: Metadata = {
  title:'盤日和 | ふたりのボードゲーム',
  description:'オセロ・チェス・五目並べ・囲碁・将棋。1台を交代で使うか、部屋番号やQRコードで友だちを招いて対戦。',
  manifest:'/app.webmanifest',
  icons: {icon:'/favicon.svg',apple:'/apple.png'},
  appleWebApp:{capable:true,title:'盤日和',statusBarStyle:'black-translucent'}
}
export const viewport:Viewport={themeColor:'#141522',width:'device-width',initialScale:1,viewportFit:'cover'}
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="ja"><body>{children}</body></html>
}
