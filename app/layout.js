import "./globals.css";
import Feedback from "./Feedback";

export const metadata = { title: "Drones 101", description: "Build your first quadcopter" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" as="image" href="/intro/enter.jpg" fetchPriority="high" />
        <link rel="preload" as="image" href="/intro/enter-drone.png" fetchPriority="high" />
        {/* the 3D library every lesson uses: fetched early so the first lesson opens faster */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="modulepreload" href="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js" crossOrigin="" />
        <link rel="modulepreload" href="https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap" />
        {/* same proportions on every screen: lay the page out at FIT_W x FIT_H and zoom it to the window (desktop only; phones keep their own layout) */}
        <script dangerouslySetInnerHTML={{ __html: "(function(){var W=1536,H=800,r=document.documentElement;function fit(){var w=innerWidth,h=innerHeight;if(w>=821){var s=Math.min(w/W,h/H);r.style.zoom=s;r.classList.add('fit');r.style.setProperty('--fit-h',(h/s)+'px')}else{r.style.zoom='';r.classList.remove('fit')}}fit();addEventListener('resize',fit)})()" }} />
        {/* first visit of this browser session: mark the page so the Start here intro covers the whole screen from the very first paint */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('d101-intro-full')!=='seen'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.dataset.intro='full'}catch(e){}" }} />
      </head>
      <body>{children}<Feedback /></body>
    </html>
  );
}
