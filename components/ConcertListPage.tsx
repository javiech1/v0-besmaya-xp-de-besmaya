"use client"

import type React from "react"
import { useRouter } from "next/navigation"
import { useClock } from "@/hooks/useClock"
import { Taskbar } from "@/components/Taskbar"
import { formatFecha, type Concierto } from "@/lib/conciertos"

interface ConcertListPageProps {
  /** Título de la ventana (va en mayúsculas en la barra). */
  title: string
  /** Texto del botón de la barra de tareas. */
  taskbarLabel: string
  conciertos: Concierto[]
  /** true: todos ya celebrados, apagados y sin venta. */
  pasados?: boolean
  /** Bloque opcional encima de la lista (p. ej. el aviso de gira terminada). */
  intro?: React.ReactNode
  /** Qué enseñar si la lista está vacía. */
  vacio?: React.ReactNode
}

/** Ventana XP a pantalla completa con una lista de conciertos. La comparten /conciertos y /gira-de-nadie. */
export function ConcertListPage({ title, taskbarLabel, conciertos, pasados = false, intro, vacio }: ConcertListPageProps) {
  const time = useClock()
  const router = useRouter()

  return (
    <div className="h-screen w-screen relative overflow-hidden">
      <img
        src="/xp-bliss-custom.jpg"
        alt="Windows XP Bliss Wallpaper"
        className="absolute inset-0 w-full h-full object-cover -z-10"
      />

      <div className="absolute inset-x-0 top-0 bottom-12 sm:bottom-10 p-1 sm:p-4 md:p-8">
        <div className="h-full bg-white border-2 border-gray-400 shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-blue-800 text-white p-2 sm:p-3 border-b border-blue-400 flex justify-between items-center flex-shrink-0">
            <h1 className="font-bold text-center text-lg sm:text-2xl flex-1">{title}</h1>
            <button
              onClick={() => router.push("/")}
              className="ml-2 sm:ml-4 w-5 h-5 sm:w-6 sm:h-6 bg-red-500 hover:bg-red-600 border border-red-700 rounded-sm flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-sm transition-colors"
              title="Cerrar"
            >
              ×
            </button>
          </div>

          <div
            className={`${pasados ? "gira-terminada " : ""}p-1 sm:p-3 md:p-6 flex-1 flex flex-col overflow-auto`}
            style={{ containerType: "inline-size", containerName: "concert-list" }}
          >
            {intro}

            {conciertos.length === 0 ? (
              vacio
            ) : (
              <div className="grid gap-2 sm:gap-3 md:gap-4">
                {conciertos.map((c) => (
                  <div key={`${c.fecha}-${c.ciudad}`} className={`concert-row ${pasados ? "concert-row-past" : ""}`}>
                    <span className="concert-fecha">{formatFecha(c.fecha)}</span>
                    <span className="concert-ciudad">{c.ciudad}</span>
                    <span className="concert-sala">{c.evento ? `${c.evento} · ${c.sala}` : c.sala}</span>
                    {!pasados && c.link ? (
                      <a className="concert-btn" href={c.link} target="_blank" rel="noopener noreferrer">
                        Tickets
                      </a>
                    ) : (
                      <button
                        className="concert-btn"
                        disabled
                        aria-label={pasados ? `${c.ciudad}: concierto ya celebrado` : `${c.ciudad}: entradas pronto`}
                      >
                        Tickets
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Taskbar time={time} onStartClick={() => {}} startDisabled>
        <div className="xp-taskbar-buttons">
          <button className="xp-taskbar-btn active">{taskbarLabel}</button>
        </div>
      </Taskbar>
    </div>
  )
}
