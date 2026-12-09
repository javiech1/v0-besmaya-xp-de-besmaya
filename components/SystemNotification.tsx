"use client"

import { useState, useEffect, useCallback } from "react"

interface SystemNotificationProps {
  /** Clave de sessionStorage: una vez cerrada, no vuelve a salir en la sesión. */
  storageKey: string
  icon: string
  text: string
  /** Botón opcional; al pulsarlo la notificación también se cierra. */
  action?: { label: string; onClick: () => void }
  /** Retraso de entrada en ms, para que no aparezcan todas de golpe. */
  delay?: number
}

/** Tarjeta de "Notificación del sistema" estilo XP. Va dentro de `.y2k-notification-stack`. */
export function SystemNotification({ storageKey, icon, text, action, delay = 300 }: SystemNotificationProps) {
  const [visible, setVisible] = useState(false)
  const [sliding, setSliding] = useState<"in" | "out" | "idle">("idle")

  useEffect(() => {
    try {
      if (sessionStorage.getItem(storageKey) === "true") return
    } catch {}

    let idleTimer: ReturnType<typeof setTimeout> | undefined
    const timer = setTimeout(() => {
      setVisible(true)
      setSliding("in")
      idleTimer = setTimeout(() => setSliding("idle"), 400)
    }, delay)

    return () => {
      clearTimeout(timer)
      clearTimeout(idleTimer)
    }
  }, [storageKey, delay])

  const handleDismiss = useCallback(() => {
    setSliding("out")
    try {
      sessionStorage.setItem(storageKey, "true")
    } catch {}
    setTimeout(() => {
      setVisible(false)
      setSliding("idle")
    }, 350)
  }, [storageKey])

  if (!visible && sliding !== "out") return null

  return (
    <div
      className={`y2k-notification ${
        sliding === "in" ? "y2k-slide-in" : sliding === "out" ? "y2k-slide-out" : ""
      }`}
    >
      <div className="y2k-notification-header">
        <span className="y2k-notification-header-title">Notificación del sistema</span>
        <button className="y2k-notification-close" onClick={handleDismiss} aria-label="Cerrar">
          x
        </button>
      </div>

      <div className="y2k-notification-body">
        <div className="y2k-notification-avatar">
          <img src={icon} alt="" width={28} height={28} style={{ objectFit: "contain" }} />
        </div>
        <div className="y2k-notification-message">
          <span className="y2k-notification-text">{text}</span>
        </div>
      </div>

      {action && (
        <div className="y2k-notification-actions">
          <button
            className="y2k-notification-btn"
            onClick={() => {
              action.onClick()
              handleDismiss()
            }}
          >
            {action.label}
          </button>
        </div>
      )}
    </div>
  )
}
