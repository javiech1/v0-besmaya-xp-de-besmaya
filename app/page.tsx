"use client"

import type React from "react"
import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useClock } from "@/hooks/useClock"
import { Taskbar } from "@/components/Taskbar"
import { MusicaContent } from "@/components/windows/MusicaWindow"
import { BioContent } from "@/components/windows/BioWindow"
import { CartelContent } from "@/components/windows/CartelWindow"
import { conciertoDestacado } from "@/lib/conciertos"
import { MuroContent } from "@/components/windows/MuroWindow"

import { SystemNotification } from "@/components/SystemNotification"
import { Screensaver } from "@/components/Screensaver"
import { BSOD } from "@/components/BSOD"
import { MiPCContent } from "@/components/windows/MiPCWindow"
import { PapeleraContent } from "@/components/windows/PapeleraWindow"
import dynamic from "next/dynamic"
const TorneoContent = dynamic(() => import("@/components/windows/TorneoWindow").then(m => m.TorneoContent), { ssr: false })

interface WindowState {
  id: string
  title: string
  content: React.ReactNode
  x: number
  y: number
  width: number
  height: number | "auto"
  isMinimized: boolean
  zIndex: number
  isInitial?: boolean
  isMaximized?: boolean
  // Geometria previa a maximizar, para restaurar
  prevRect?: { x: number; y: number; width: number; height: number | "auto" }
}

// "move" arrastra; el resto son las 8 asas de redimensionado (puntos cardinales)
type InteractMode = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"

interface InteractState {
  mode: InteractMode | null
  windowId: string | null
  startX: number
  startY: number
  // Geometria de la ventana al empezar (altura ya medida si era "auto")
  startRect: { x: number; y: number; width: number; height: number }
}

const RESIZE_HANDLES: Exclude<InteractMode, "move">[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"]
// En sintonia con el min-width/min-height de .window en globals.css
const MIN_WINDOW_W = 300
const MIN_WINDOW_H = 200

// Altura del taskbar XP
const TASKBAR_HEIGHT = 40

// Tienda de merch y disco en Acqustic
const TIENDA_URL = "https://acqustic-platform.sumupstore.com/categoria/besmaya"

// Key used to persist open window IDs across navigations
const OPEN_WINDOWS_KEY = "open_window_ids"

// Alto del marco de la ventana del cartel (cabecera + márgenes + padding + botón).
const CARTEL_CHROME = 128
// Proporción del cartel destacado (1600x2000).
const CARTEL_RATIO = 2000 / 1600
// El cartel es más estrecho que la ventana: bordes, márgenes y padding laterales.
const CONTENT_INSET = 38
// Alto aproximado de la ventana Mi PC con todo su contenido.
const MI_PC_HEIGHT = 480

type Placement = { x: number; y: number; width: number; height: number | "auto" }

// Única fuente de las posiciones del escritorio: la usan la creación inicial,
// el cambio de modo móvil<->escritorio, la restauración al volver de otra
// página y abrir la ventana de nuevo.
// Al entrar solo se abre la ventana del cartel, centrada y del tamaño justo
// para que el cartel entero y el botón de entradas quepan en pantalla. Si aun
// así no cabe (pantalla muy baja, o el usuario la achica), el cartel encoge
// por CSS (`.cartel-ventana`): nunca se corta.
function desktopLayout(screenWidth: number, screenHeight: number): Record<string, Placement> {
  const scale = screenWidth < 1024 ? Math.max(0.75, screenWidth / 1024) : 1
  const available = screenHeight - TASKBAR_HEIGHT - 40
  const maxPorAlto = (available - CARTEL_CHROME) / CARTEL_RATIO + CONTENT_INSET
  const width = Math.max(MIN_WINDOW_W, Math.min(420, screenWidth * 0.32 * scale, maxPorAlto))
  const height = Math.max(MIN_WINDOW_H, Math.min((width - CONTENT_INSET) * CARTEL_RATIO + CARTEL_CHROME, available))

  return {
    cartel: {
      x: Math.max(0, (screenWidth - width) / 2),
      y: Math.max(0, (screenHeight - TASKBAR_HEIGHT - height) / 2),
      width,
      height,
    },
  }
}

export default function BesmayaDesktop() {
  const [windows, setWindows] = useState<WindowState[]>([])
  const [interact, setInteract] = useState<InteractState>({
    mode: null,
    windowId: null,
    startX: 0,
    startY: 0,
    startRect: { x: 0, y: 0, width: 0, height: 0 },
  })
  const time = useClock()
  const [nextZIndex, setNextZIndex] = useState(100)
  const [selectedIcon, setSelectedIcon] = useState<string | null>(null)
  const [isStartMenuOpen, setIsStartMenuOpen] = useState(false)

  const [isDesktop, setIsDesktop] = useState(false)
  const [isDesktopDetermined, setIsDesktopDetermined] = useState(false)
  const [isSmallDesktop, setIsSmallDesktop] = useState(false)
  const [isLandscapeMobile, setIsLandscapeMobile] = useState(false)
  const [hasFinePointer, setHasFinePointer] = useState(false)
  const [initialWindowsCreated, setInitialWindowsCreated] = useState(false)
  const [isScreensaverActive, setIsScreensaverActive] = useState(false)
  const [bsodTrigger, setBsodTrigger] = useState<string | null>(null)
  const screensaverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const router = useRouter()
  const iconsContainerRef = useRef<HTMLDivElement>(null)
  const forcedMobileByCollision = useRef(false)
  const collisionEntryHeight = useRef<number>(0)

  // Helper: build window title & content from an ID
  const windowMeta = useMemo(() => {
    const meta: Record<string, { title: string; content: React.ReactNode }> = {
      "cartel": { title: conciertoDestacado()?.evento ?? "Conciertos", content: <CartelContent /> },
      "muro": { title: "El Muro de Nadie", content: <MuroContent /> },
      "musica": { title: "Música", content: <MusicaContent /> },
      "bio": { title: "Bio", content: <BioContent /> },
      "mi-pc": { title: "Mi PC", content: <MiPCContent /> },
      "papelera": { title: "Papelera de reciclaje", content: <PapeleraContent /> },
      "torneo": { title: "Torneo de Nadie", content: <TorneoContent /> },
    }
    return meta
  }, [])


  useEffect(() => {
    // Detectar capacidad de puntero fino (ratón)
    const pointerQuery = window.matchMedia('(pointer: fine)')
    const updatePointer = () => setHasFinePointer(pointerQuery.matches)
    updatePointer()
    pointerQuery.addEventListener('change', updatePointer)

    const checkScreenSize = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      const isLandscape = w > h
      const hasPointer = pointerQuery.matches

      // Ancho mínimo para que quepan todos los iconos en desktop
      // 6 iconos × 140px + margen = ~880px
      const MIN_DESKTOP_WIDTH = 880

      // Desktop SOLO si tiene puntero fino (ratón) Y caben los iconos
      // Sin puntero fino = siempre móvil, sin importar tamaño de pantalla
      let isDesktopMode = hasPointer && w >= MIN_DESKTOP_WIDTH

      // Si es desktop, verificar si los iconos tocan la taskbar
      if (isDesktopMode && iconsContainerRef.current) {
        const iconsRect = iconsContainerRef.current.getBoundingClientRect()
        const taskbarTop = h - TASKBAR_HEIGHT
        const iconHeight = 130
        const enterThreshold = iconHeight * 0.2

        if (forcedMobileByCollision.current) {
          // Ya en móvil por colisión: solo salir si hay suficiente altura extra
          if (h > collisionEntryHeight.current + 100) {
            forcedMobileByCollision.current = false
            collisionEntryHeight.current = 0
          } else {
            isDesktopMode = false
          }
        } else {
          // Verificar si debemos entrar a móvil por colisión
          if (iconsRect.bottom > taskbarTop + enterThreshold) {
            forcedMobileByCollision.current = true
            collisionEntryHeight.current = h
            isDesktopMode = false
          }
        }
      }

      // Forzar landscape cuando móvil por colisión vertical (pantalla desktop sin altura)
      const shouldBeLandscapeMobile = forcedMobileByCollision.current
        ? true
        : (!isDesktopMode && isLandscape)

      setIsDesktop(isDesktopMode)
      setIsSmallDesktop(isDesktopMode && w < 1024)
      setIsLandscapeMobile(shouldBeLandscapeMobile)
      setIsDesktopDetermined(true)
    }
    checkScreenSize()
    window.addEventListener("resize", checkScreenSize)
    window.addEventListener("orientationchange", checkScreenSize)
    return () => {
      window.removeEventListener("resize", checkScreenSize)
      window.removeEventListener("orientationchange", checkScreenSize)
      pointerQuery.removeEventListener('change', updatePointer)
    }
  }, [])

  // Los iconos y el menú Inicio navegan a /conciertos y /gira-de-nadie con
  // router.push, que descarga el chunk al pulsar: sin esto no hay prefetch.
  useEffect(() => {
    router.prefetch("/conciertos")
    router.prefetch("/gira-de-nadie")
  }, [router])

  // Persist open window IDs to sessionStorage so they survive navigation to /conciertos or /gira-de-nadie
  useEffect(() => {
    if (!initialWindowsCreated) return
    try {
      const ids = windows.map(w => w.id)
      sessionStorage.setItem(OPEN_WINDOWS_KEY, JSON.stringify(ids))
    } catch {
      // sessionStorage not available
    }
  }, [windows, initialWindowsCreated])

  // Clamping de ventanas cuando el viewport se reduce (solo en desktop)
  useEffect(() => {
    if (!isDesktop) return

    const handleViewportResize = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight

      setWindows(prev => prev.map(w => {
        // Las maximizadas siguen al viewport
        if (w.isMaximized) {
          return { ...w, x: 0, y: 0, width: vw, height: vh - TASKBAR_HEIGHT }
        }
        // Que ninguna ventana quede más grande que la pantalla
        const width = Math.min(w.width, vw)
        const height = typeof w.height === "number" ? Math.min(w.height, vh - TASKBAR_HEIGHT) : w.height
        const windowHeight = typeof height === "number" ? height : 400
        const maxX = Math.max(0, vw - width)
        const maxY = Math.max(0, vh - windowHeight - TASKBAR_HEIGHT)

        return {
          ...w,
          width,
          height,
          x: Math.max(0, Math.min(w.x, maxX)),
          y: Math.max(0, Math.min(w.y, maxY)),
        }
      }))
    }

    window.addEventListener("resize", handleViewportResize)
    return () => window.removeEventListener("resize", handleViewportResize)
  }, [isDesktop])

  // Adaptar ventanas iniciales cuando cambia el modo desktop↔móvil
  useEffect(() => {
    if (!isDesktopDetermined || !initialWindowsCreated) return

    const screenWidth = window.innerWidth
    const screenHeight = window.innerHeight
    const layout = desktopLayout(screenWidth, screenHeight)

    setWindows(prev => prev.map(w => {
      if (!w.isInitial) return w

      if (!isDesktop) {
        // Modo móvil: ancho completo
        return { ...w, x: 0, y: 0, width: screenWidth }
      }

      const placement = layout[w.id]
      return placement ? { ...w, ...placement } : w
    }))
  }, [isDesktop, isDesktopDetermined, initialWindowsCreated])

  useEffect(() => {
    // Mover y redimensionar comparten bucle. Un update por frame como maximo:
    // los ratones modernos disparan pointermove a 120+/s y cada uno provocaba
    // un setState (jank al arrastrar).
    let rafId: number | null = null
    const handlePointerMove = (e: PointerEvent) => {
      const mode = interact.mode
      if (!mode || !interact.windowId) return

      const clientX = e.clientX
      const clientY = e.clientY
      if (rafId !== null) return
      rafId = requestAnimationFrame(() => {
        rafId = null
        const dx = clientX - interact.startX
        const dy = clientY - interact.startY
        const { startRect } = interact
        const vw = window.innerWidth
        const vh = window.innerHeight - TASKBAR_HEIGHT

        setWindows((prev) =>
          prev.map((w) => {
            if (w.id !== interact.windowId) return w

            if (mode === "move") {
              const h = typeof w.height === "number" ? w.height : startRect.height
              return {
                ...w,
                x: Math.max(0, Math.min(vw - w.width, startRect.x + dx)),
                y: Math.max(0, Math.min(vh - h, startRect.y + dy)),
              }
            }

            // Redimensionado: cada borde mueve su lado; el opuesto queda fijo.
            let { x, y, width, height } = startRect
            if (mode.includes("e")) width = startRect.width + dx
            if (mode.includes("s")) height = startRect.height + dy
            if (mode.includes("w")) {
              width = startRect.width - dx
              x = startRect.x + dx
            }
            if (mode.includes("n")) {
              height = startRect.height - dy
              y = startRect.y + dy
            }

            // Minimos: el lado que se esta moviendo cede, el fijo no se toca
            if (width < MIN_WINDOW_W) {
              if (mode.includes("w")) x -= MIN_WINDOW_W - width
              width = MIN_WINDOW_W
            }
            if (height < MIN_WINDOW_H) {
              if (mode.includes("n")) y -= MIN_WINDOW_H - height
              height = MIN_WINDOW_H
            }

            // Clamp al viewport (sin empujar el lado fijo)
            if (x < 0) {
              width += x
              x = 0
            }
            if (y < 0) {
              height += y
              y = 0
            }
            width = Math.min(width, vw - x)
            height = Math.min(height, vh - y)

            return { ...w, x, y, width, height }
          }),
        )
      })
    }

    const handlePointerUp = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
      setInteract((prev) => ({ ...prev, mode: null, windowId: null }))
    }

    if (interact.mode) {
      document.addEventListener("pointermove", handlePointerMove)
      document.addEventListener("pointerup", handlePointerUp)
      document.addEventListener("pointercancel", handlePointerUp)
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      document.removeEventListener("pointermove", handlePointerMove)
      document.removeEventListener("pointerup", handlePointerUp)
      document.removeEventListener("pointercancel", handlePointerUp)
    }
  }, [interact])

  useEffect(() => {
    // Wait until isDesktop has been properly determined
    if (!isDesktopDetermined) return
    if (initialWindowsCreated) return

    // Check if windows were already created in this session
    if (typeof window !== "undefined" && sessionStorage.getItem("initialWindowsCreated") === "true") {
      // On mobile, don't restore windows — they are opened on demand via notifications/icons
      if (!isDesktop) {
        setWindows([])
        setNextZIndex(100)
        setInitialWindowsCreated(true)
        return
      }
      // Restore previously open windows (e.g. after navigating back from /conciertos)
      try {
        const savedIds = sessionStorage.getItem(OPEN_WINDOWS_KEY)
        if (savedIds) {
          const ids: string[] = JSON.parse(savedIds)
          const screenWidth = window.innerWidth
          const screenHeight = window.innerHeight
          const isSmall = screenWidth < 1024
          const scale = isSmall ? Math.max(0.75, screenWidth / 1024) : 1
          const layout = desktopLayout(screenWidth, screenHeight)
          let zIdx = 100

          const restored: WindowState[] = ids
            .filter(id => windowMeta[id])
            .map((id, i) => {
              const meta = windowMeta[id]
              const placement = layout[id]
              let w: number, h: number | "auto", x: number, y: number
              if (!isDesktop) {
                w = screenWidth; h = "auto"; x = 0; y = 0
              } else if (placement) {
                ({ x, y, width: w, height: h } = placement)
              } else {
                w = Math.min(400, screenWidth * 0.4) * scale
                const cascadeOffset = (i % 5) * (isSmall ? 20 : 30)
                x = Math.max(0, Math.min(50 + cascadeOffset, screenWidth - w))
                y = Math.max(0, Math.min(50 + cascadeOffset, screenHeight - 400 - TASKBAR_HEIGHT))
                h = 400
              }
              zIdx++
              return {
                id,
                title: meta.title,
                content: meta.content,
                x, y, width: w, height: h,
                isMinimized: false,
                zIndex: zIdx,
                isInitial: Boolean(placement),
              }
            })

          if (restored.length > 0) {
            setWindows(restored)
            setNextZIndex(zIdx + 1)
          }
        }
      } catch {
        // Failed to restore, start fresh
      }
      setInitialWindowsCreated(true)
      return
    }

    const screenWidth = typeof window !== "undefined" ? window.innerWidth : 1024
    const screenHeight = typeof window !== "undefined" ? window.innerHeight : 768

    // Al entrar solo se abre el cartel del próximo concierto, si lo hay.
    // En móvil va a pantalla completa; en escritorio, centrada.
    if (conciertoDestacado()) {
      const placement: Placement = isDesktop
        ? desktopLayout(screenWidth, screenHeight).cartel
        : { x: 0, y: 0, width: screenWidth, height: "auto" }

      setWindows([{
        id: "cartel",
        title: windowMeta.cartel.title,
        content: windowMeta.cartel.content,
        ...placement,
        isMinimized: false,
        zIndex: 101,
        isInitial: true,
      }])
      setNextZIndex(102)
    }
    setInitialWindowsCreated(true)
    sessionStorage.setItem("initialWindowsCreated", "true")
  }, [isDesktop, isDesktopDetermined, initialWindowsCreated])


  const openWindow = (id: string, title: string, content: React.ReactNode) => {
    const existingWindow = windows.find((w) => w.id === id)
    if (existingWindow) {
      if (existingWindow.isMinimized) {
        setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: false, zIndex: nextZIndex } : w)))
        setNextZIndex((prev) => prev + 1)
      } else {
        focusWindow(id)
      }
      return
    }

    const vw = window.innerWidth
    const vh = window.innerHeight

    // Factor de escala para escritorios pequeños (640-1024px)
    const scale = vw < 1024 ? Math.max(0.75, vw / 1024) : 1

    // Dimensiones base responsivas
    // El cartel tiene su sitio fijo, el mismo que al entrar
    const placement = isDesktop ? desktopLayout(vw, vh)[id] : undefined
    if (placement) {
      setWindows((prev) => [...prev, { id, title, content, ...placement, isMinimized: false, zIndex: nextZIndex, isInitial: true }])
      setNextZIndex((prev) => prev + 1)
      return
    }

    let windowWidth: number
    let windowHeight: number

    if (id === "musica") {
      windowWidth = Math.min(306, vw * 0.4) * scale
      windowHeight = Math.min(388, vh * 0.6)
    } else if (id === "welcome") {
      windowWidth = Math.min(420, vw * 0.45) * scale
      windowHeight = Math.min(520, vh * 0.7)
    } else if (id === "welcome-mobile") {
      windowWidth = Math.min(350, vw * 0.4) * scale
      windowHeight = Math.min(600, vh * 0.75)
    } else if (id === "muro") {
      windowWidth = Math.min(400, vw * 0.45) * scale
      windowHeight = Math.min(500, vh * 0.65)
    } else if (id === "torneo") {
      windowWidth = Math.min(420, vw * 0.45) * scale
      windowHeight = Math.min(560, vh * 0.72)
    } else if (id === "mi-pc") {
      // Se ajusta a su contenido (altura "auto" abajo); esto es su alto
      // aproximado, para centrarla y que quepa entera en pantalla.
      windowWidth = Math.min(440, vw * 0.4) * scale
      windowHeight = Math.min(MI_PC_HEIGHT, vh - TASKBAR_HEIGHT)
    } else {
      windowWidth = Math.min(600, vw * 0.6) * scale
      windowHeight = Math.min(400, vh * 0.55)
    }

    // Tamaño mínimo usable
    windowWidth = Math.max(280, windowWidth)
    windowHeight = Math.max(200, windowHeight)

    // Posición centrada con cascade offset para cada ventana nueva
    const idx = windows.length % 5
    const centerX = Math.max(0, (vw - windowWidth) / 2)
    const centerY = Math.max(0, (vh - windowHeight - TASKBAR_HEIGHT) / 2)
    const offsetX = (idx - 2) * 80  // -160, -80, 0, 80, 160
    const offsetY = idx * 40
    const x = Math.max(0, Math.min(centerX + offsetX, vw - windowWidth))
    const y = Math.max(0, Math.min(centerY + offsetY - 80, vh - windowHeight - TASKBAR_HEIGHT))

    const newWindow: WindowState = {
      id,
      title,
      content,
      x,
      y,
      width: windowWidth,
      height: id === "mi-pc" ? "auto" : windowHeight,
      isMinimized: false,
      zIndex: nextZIndex,
    }

    setWindows((prev) => [...prev, newWindow])
    setNextZIndex((prev) => prev + 1)
  }

  const closeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id))
  }, [])

  const minimizeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w)))
  }, [])

  const focusWindow = useCallback((id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, zIndex: nextZIndex } : w)))
    setNextZIndex((prev) => prev + 1)
  }, [nextZIndex])

  const startInteraction = (e: React.PointerEvent, windowId: string, mode: InteractMode) => {
    // En móvil las ventanas son fullscreen: ni drag ni resize
    if (!isDesktop) return
    // Solo boton principal / toque
    if (e.button !== 0) return

    const windowItem = windows.find((w) => w.id === windowId)
    if (!windowItem || windowItem.isMaximized) return

    // Altura "auto": medirla del DOM. Para redimensionar hace falta un numero
    // concreto en el estado; para mover basta con conocerla para el clamp.
    const el = (e.currentTarget as HTMLElement).closest(".window") as HTMLElement | null
    const measuredH = typeof windowItem.height === "number" ? windowItem.height : (el?.offsetHeight ?? 400)
    if (mode !== "move" && typeof windowItem.height !== "number") {
      setWindows((prev) => prev.map((w) => (w.id === windowId ? { ...w, height: measuredH } : w)))
    }

    e.preventDefault()
    setInteract({
      mode,
      windowId,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { x: windowItem.x, y: windowItem.y, width: windowItem.width, height: measuredH },
    })
    focusWindow(windowId)
  }

  const toggleMaximize = (windowId: string) => {
    if (!isDesktop) return
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== windowId) return w
        if (w.isMaximized) {
          // Restaurar geometria previa
          const r = w.prevRect
          return {
            ...w,
            isMaximized: false,
            x: r?.x ?? w.x,
            y: r?.y ?? w.y,
            width: r?.width ?? w.width,
            height: r?.height ?? w.height,
            prevRect: undefined,
          }
        }
        return {
          ...w,
          isMaximized: true,
          prevRect: { x: w.x, y: w.y, width: w.width, height: w.height },
          x: 0,
          y: 0,
          width: window.innerWidth,
          height: window.innerHeight - TASKBAR_HEIGHT,
        }
      }),
    )
    focusWindow(windowId)
  }

  const handleIconClick = (iconId: string) => {
    switch (iconId) {
      case "tienda":
        window.open(TIENDA_URL, "_blank")
        break
      case "musica":
        if (!isDesktop) {
          // En móvil, abrir Spotify (app si instalada, o web player)
          window.location.href = "https://open.spotify.com/playlist/0iXYV9B7pvlsZKqJEfOk5V"
        } else {
          openWindow("musica", "Música", <MusicaContent />)
        }
        break
      case "bio":
        openWindow("bio", "Bio", <BioContent />)
        break
      case "muro":
        openWindow("muro", "El Muro de Nadie", <MuroContent />)
        break
      case "conciertos":
        router.push("/conciertos")
        break
      case "gira":
        router.push("/gira-de-nadie")
        break
      case "videos":
        window.open("https://www.youtube.com/@BESMAYA", "_blank")
        break
      case "mi-pc":
        openWindow("mi-pc", "Mi PC", <MiPCContent />)
        break
      case "papelera":
        openWindow("papelera", "Papelera de reciclaje", <PapeleraContent />)
        break
      case "torneo":
        openWindow("torneo", "Torneo de Nadie", <TorneoContent />)
        break
    }
    setSelectedIcon(null)
  }

  // Concierto del cartel: lo anuncia su notificación mientras no haya pasado
  const destacado = useMemo(() => conciertoDestacado(), [])

  const handleBSODDismiss = useCallback(() => {
    setBsodTrigger(null)
  }, [])

  const toggleStartMenu = () => {
    setIsStartMenuOpen(!isStartMenuOpen)
  }

  // Sync --app-height and --app-offset-top with visualViewport for mobile keyboard handling.
  // On iOS Safari, when the keyboard opens the browser scrolls the layout viewport down
  // but position:fixed elements stay at the top of the layout viewport (off-screen).
  // We use visualViewport.offsetTop to reposition them into the visible area.
  useEffect(() => {
    const update = () => {
      const vv = window.visualViewport
      if (vv) {
        document.documentElement.style.setProperty('--app-height', `${vv.height}px`)
        document.documentElement.style.setProperty('--app-offset-top', `${vv.offsetTop}px`)
        // Teclado abierto: el visual viewport queda bastante mas bajo que el layout.
        // La taskbar esta tapada por el teclado, asi que las ventanas no deben
        // reservar su hueco (si no, queda una franja de escritorio entre la
        // ventana y el teclado).
        const kbOpen = vv.height < window.innerHeight - 100
        document.documentElement.style.setProperty('--taskbar-visible', kbOpen ? '0' : '1')
      } else {
        document.documentElement.style.setProperty('--app-height', `${window.innerHeight}px`)
        document.documentElement.style.setProperty('--app-offset-top', '0px')
        document.documentElement.style.setProperty('--taskbar-visible', '1')
      }
    }
    update()
    // Listen for both resize (keyboard open/close) and scroll (viewport shift)
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  // Prevent body scroll on iOS: block touchmove unless inside a scrollable element
  useEffect(() => {
    let startY = 0
    const onTouchStart = (e: TouchEvent) => {
      startY = e.touches[0].clientY
    }
    const onTouchMove = (e: TouchEvent) => {
      const dy = e.touches[0].clientY - startY
      let el = e.target as HTMLElement | null
      while (el && el !== document.documentElement) {
        const { overflowY } = window.getComputedStyle(el)
        if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
          const { scrollTop, scrollHeight, clientHeight } = el
          if (dy > 0 && scrollTop > 0) return
          if (dy < 0 && scrollTop + clientHeight < scrollHeight) return
          break
        }
        el = el.parentElement
      }
      e.preventDefault()
    }
    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
    }
  }, [])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (isStartMenuOpen && !target.closest(".start-menu") && !target.closest(".xp-start-btn")) {
        setIsStartMenuOpen(false)
      }
    }

    document.addEventListener("click", handleClickOutside)
    return () => document.removeEventListener("click", handleClickOutside)
  }, [isStartMenuOpen])

  // Screensaver: activate after 60s of inactivity (desktop only)
  useEffect(() => {
    if (!isDesktop) return

    const IDLE_TIMEOUT = 30_000

    const startTimer = () => {
      if (screensaverTimerRef.current) clearTimeout(screensaverTimerRef.current)
      screensaverTimerRef.current = setTimeout(() => setIsScreensaverActive(true), IDLE_TIMEOUT)
    }

    const onActivity = () => {
      // Only reset if screensaver is not active (deactivation is handled by the Screensaver component)
      setIsScreensaverActive(prev => {
        if (!prev) startTimer()
        return prev
      })
    }

    startTimer()
    window.addEventListener("mousemove", onActivity)
    window.addEventListener("keydown", onActivity)
    window.addEventListener("click", onActivity)

    return () => {
      if (screensaverTimerRef.current) clearTimeout(screensaverTimerRef.current)
      window.removeEventListener("mousemove", onActivity)
      window.removeEventListener("keydown", onActivity)
      window.removeEventListener("click", onActivity)
    }
  }, [isDesktop])

  const handleScreensaverDeactivate = useCallback(() => {
    setIsScreensaverActive(false)
    // Restart idle timer
    if (screensaverTimerRef.current) clearTimeout(screensaverTimerRef.current)
    screensaverTimerRef.current = setTimeout(() => setIsScreensaverActive(true), 30_000)
  }, [])

  // Listen for BSOD events from MuroWindow
  useEffect(() => {
    const onBSOD = (e: Event) => {
      const detail = (e as CustomEvent).detail
      setBsodTrigger(detail)
    }
    window.addEventListener("bsod", onBSOD)
    return () => window.removeEventListener("bsod", onBSOD)
  }, [])

  return (
    <div className={`h-screen w-screen relative overflow-hidden ${isLandscapeMobile ? 'landscape-mobile' : ''}`}>
      <img
        src="/xp-bliss-custom.jpg"
        alt="Windows XP Bliss Wallpaper"
        className="absolute inset-0 w-full h-full object-cover -z-10"
      />

      <div
        ref={iconsContainerRef}
        className={`desktop-icons ${
        isLandscapeMobile
          ? ''
          : isDesktop
            ? 'absolute top-8 left-8 flex flex-wrap gap-5'
            : 'absolute top-8 left-8 grid grid-cols-2 gap-5'
      }`}>
        <div
          className={`desktop-icon ${selectedIcon === "conciertos" ? "selected" : ""}`}
          onClick={() => handleIconClick("conciertos")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/entradas.svg" alt="Conciertos" />
          </div>
          <span>Conciertos</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "gira" ? "selected" : ""}`}
          onClick={() => handleIconClick("gira")}
        >
          <div className="desktop-icon-image-wrapper icon-conciertos">
            <img src="/icons/conciertos.png" alt="La gira de Nadie" />
          </div>
          <span>La gira de Nadie</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "tienda" ? "selected" : ""}`}
          onClick={() => handleIconClick("tienda")}
        >
          <div className="desktop-icon-image-wrapper icon-vinilo">
            <img src="/icons/vinilo.png" alt="Tienda" />
          </div>
          <span>Tienda</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "muro" ? "selected" : ""}`}
          onClick={() => handleIconClick("muro")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/muro.svg" alt="El Muro de Nadie" />
          </div>
          <span>El Muro de Nadie</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "musica" ? "selected" : ""}`}
          onClick={() => handleIconClick("musica")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/musica.png" alt="Música" />
          </div>
          <span>Música</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "videos" ? "selected" : ""}`}
          onClick={() => handleIconClick("videos")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/videos.png" alt="Videos" />
          </div>
          <span>Videos</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "bio" ? "selected" : ""}`}
          onClick={() => handleIconClick("bio")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/bio.png" alt="Bio" />
          </div>
          <span>Bio</span>
        </div>

        <div
          className={`desktop-icon ${selectedIcon === "torneo" ? "selected" : ""}`}
          onClick={() => handleIconClick("torneo")}
        >
          <div className="desktop-icon-image-wrapper">
            <img src="/icons/torneo.svg" alt="Torneo de Nadie" />
          </div>
          <span>Torneo de Nadie</span>
        </div>
      </div>

      {/* Bottom-right desktop icons: Mi PC + Papelera */}
      {isDesktop && (
        <div className="absolute bottom-12 right-4 flex gap-3">
          <div
            className={`desktop-icon ${selectedIcon === "mi-pc" ? "selected" : ""}`}
            onClick={() => handleIconClick("mi-pc")}
          >
            <div className="desktop-icon-image-wrapper">
              <img src="/icons/mi-pc.svg" alt="Mi PC" />
            </div>
            <span>Mi PC</span>
          </div>
          <div
            className={`desktop-icon ${selectedIcon === "papelera" ? "selected" : ""}`}
            onClick={() => handleIconClick("papelera")}
          >
            <div className="desktop-icon-image-wrapper">
              <img src="/icons/papelera.svg" alt="Papelera" />
            </div>
            <span>Papelera</span>
          </div>
        </div>
      )}

      {windows
        .filter((w) => !w.isMinimized)
        .map((windowItem) => (
          <div
            key={windowItem.id}
            className={`window ${windowItem.isMaximized ? 'maximized' : ''} ${!isDesktop ? 'mobile-window' : ''} ${!isDesktop && windowItem.id === 'cartel' ? 'mobile-window-fit' : ''}`}
            style={isDesktop ? {
              left: windowItem.x,
              top: windowItem.y,
              width: windowItem.width,
              height: windowItem.height,
              zIndex: windowItem.zIndex,
              pointerEvents: "auto",
            } : {
              zIndex: windowItem.zIndex,
              pointerEvents: "auto",
            }}
            onClick={() => focusWindow(windowItem.id)}
          >
            <div
              className="window-header flex items-center justify-between"
              onPointerDown={(e) => startInteraction(e, windowItem.id, "move")}
              onDoubleClick={(e) => {
                // Doble clic en la barra (no en los botones) maximiza/restaura
                if ((e.target as HTMLElement).closest(".window-controls")) return
                toggleMaximize(windowItem.id)
              }}
            >
              <span className="window-title flex-1 truncate pr-2">{windowItem.title}</span>
              <div className="window-controls flex-shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                <button className="window-control minimize" onClick={() => minimizeWindow(windowItem.id)}>
                  −
                </button>
                {isDesktop && (
                  <button
                    className="window-control maximize"
                    title={windowItem.isMaximized ? "Restaurar" : "Maximizar"}
                    onClick={() => toggleMaximize(windowItem.id)}
                  >
                    {windowItem.isMaximized ? "❐" : "□"}
                  </button>
                )}
                <button className="window-control close" onClick={() => closeWindow(windowItem.id)}>
                  ×
                </button>
              </div>
            </div>
            <div className={windowItem.id === "musica" ? "window-content-musica" : "window-content"}>{windowItem.content}</div>
            {isDesktop && !windowItem.isMaximized &&
              RESIZE_HANDLES.map((dir) => (
                <div
                  key={dir}
                  className={`resize-handle resize-${dir}`}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    startInteraction(e, windowItem.id, dir)
                  }}
                />
              ))}
          </div>
        ))}

      {isStartMenuOpen && (
        <div className="start-menu">
          <div className="start-menu-layout">
            {/* Blue sidebar on the left */}
            <div className="start-menu-sidebar bg-blue-500 p-4">
              <div className="start-menu-user">
                <div className="start-menu-avatar"></div>
                <span className="text-white">Usuario</span>
              </div>
            </div>

            {/* White content area on the right */}
            <div className="start-menu-items bg-white p-4">
              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  openWindow("musica", "Música", <MusicaContent />)
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/musica.png" alt="Música" width={32} height={32} />
                <span>Música</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  openWindow("bio", "Bio", <BioContent />)
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/bio.png" alt="Bio" width={32} height={32} />
                <span>Bio</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  openWindow("muro", "El Muro de Nadie", <MuroContent />)
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/muro.svg" alt="El Muro" width={32} height={32} />
                <span>El Muro de Nadie</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  openWindow("torneo", "Torneo de Nadie", <TorneoContent />)
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/torneo.svg" alt="Torneo de Nadie" width={32} height={32} />
                <span>Torneo de Nadie</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  router.push("/conciertos")
                }}
              >
                <img src="/icons/entradas.svg" alt="Conciertos" width={32} height={32} />
                <span>Conciertos</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  router.push("/gira-de-nadie")
                }}
              >
                <img src="/icons/conciertos.png" alt="La gira de Nadie" width={32} height={32} />
                <span>La gira de Nadie</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  window.open(TIENDA_URL, "_blank")
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/vinilo.png" alt="Tienda" width={32} height={32} />
                <span>Tienda</span>
              </div>

              <div
                className="start-menu-item flex items-center space-x-2 mb-2 cursor-pointer"
                onClick={() => {
                  window.open("https://www.youtube.com/@BESMAYA", "_blank")
                  setIsStartMenuOpen(false)
                }}
              >
                <img src="/icons/videos.png" alt="Videos" width={32} height={32} />
                <span>Videos</span>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Notificaciones: entradas del próximo concierto, el disco y el fin de
          la gira. La pila flex las coloca por altura real. Solo en escritorio:
          en móvil tapaban el cartel, que ya anuncia el concierto. */}
      {isDesktopDetermined && isDesktop && (
      <div className="y2k-notification-stack">
        {destacado?.link && (
          <SystemNotification
            storageKey="besmaya_friends_notification_shown"
            icon="/icons/entradas.svg"
            text="Entradas de Besmaya & Friends"
            action={{ label: "comprar", onClick: () => window.open(destacado.link, "_blank", "noopener") }}
            delay={300}
          />
        )}
        <SystemNotification
          storageKey="album_notification_shown"
          icon="/icons/vinilo.png"
          text="Ya disponible el álbum en físico"
          action={{ label: "comprar", onClick: () => window.open(TIENDA_URL, "_blank", "noopener") }}
          delay={450}
        />
        <SystemNotification
          storageKey="gira_terminada_notification_shown"
          icon="/icons/conciertos.png"
          text="¡La gira de Nadie se ha acabado!"
          delay={600}
        />
      </div>
      )}

      <Taskbar time={time} onStartClick={toggleStartMenu} showSocialLinks>
          {/* Indicadores de ventanas en móvil */}
          {!isDesktop && windows.length > 0 && (
            <div className="flex gap-1 ml-2">
              {windows.map((w) => (
                <button
                  key={w.id}
                  className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                    !w.isMinimized ? 'bg-blue-400/80' : 'bg-blue-600/60'
                  }`}
                  onClick={() => {
                    if (w.isMinimized) {
                      setWindows(prev => prev.map(win =>
                        win.id === w.id ? {...win, isMinimized: false, zIndex: nextZIndex} : win
                      ))
                      setNextZIndex(prev => prev + 1)
                    } else {
                      minimizeWindow(w.id)
                    }
                  }}
                  title={w.title}
                >
                  <span className="text-xs">{w.id === 'cartel' ? '🎫' : w.id === 'muro' ? '🧱' : '📄'}</span>
                </button>
              ))}
            </div>
          )}

          {/* Botones de ventanas - solo desktop */}
          {isDesktop && (
          <div className="xp-taskbar-buttons flex-1 flex overflow-hidden ml-2">
          {windows.map((windowItem) => (
            <button
              key={windowItem.id}
              className={`xp-taskbar-btn ${!windowItem.isMinimized ? "active" : ""} px-2 py-1 text-xs max-w-[120px] truncate`}
              onClick={() => {
                if (windowItem.isMinimized) {
                  setWindows((prev) =>
                    prev.map((w) => (w.id === windowItem.id ? { ...w, isMinimized: false, zIndex: nextZIndex } : w)),
                  )
                  setNextZIndex((prev) => prev + 1)
                } else {
                  minimizeWindow(windowItem.id)
                }
              }}
            >
              {windowItem.title}
            </button>
          ))}
        </div>
        )}
      </Taskbar>

      {isScreensaverActive && <Screensaver onDeactivate={handleScreensaverDeactivate} />}
      {bsodTrigger && <BSOD trigger={bsodTrigger} onDismiss={handleBSODDismiss} />}
    </div>
  )
}

