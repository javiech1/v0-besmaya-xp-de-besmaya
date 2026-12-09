"use client"

import { useState } from "react"
import type React from "react"
import { conciertoDestacado, formatFecha } from "@/lib/conciertos"

const stop = (e: React.MouseEvent) => e.stopPropagation()

/**
 * Ventana del cartel del próximo concierto, la que se abre al entrar.
 * El cartel escala para caber entero en la ventana (ver `.cartel-ventana` en
 * globals.css) y el botón de entradas queda siempre a la vista.
 */
export function CartelContent() {
  const [isLoaded, setIsLoaded] = useState(false)
  const concierto = conciertoDestacado()

  if (!concierto) {
    return <p className="text-gray-600 text-sm italic text-center py-6">Pronto más fechas</p>
  }

  const nombre = concierto.evento ?? concierto.sala
  const alt = `${nombre} — ${concierto.sala}, ${concierto.ciudad}, ${formatFecha(concierto.fecha)}`
  const img = (
    <img
      src={concierto.cartel}
      alt={alt}
      className={`transition-opacity duration-300 ${isLoaded ? "opacity-100" : "opacity-0"}`}
      onLoad={() => setIsLoaded(true)}
    />
  )

  return (
    <div className="cartel-ventana">
      {concierto.link ? (
        // El cartel también lleva a las entradas; el botón es el camino accesible
        <a
          className="cartel-ventana-poster"
          href={concierto.link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
          tabIndex={-1}
          aria-hidden="true"
        >
          {img}
        </a>
      ) : (
        <div className="cartel-ventana-poster">{img}</div>
      )}
      {concierto.link && (
        <a
          href={concierto.link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
          className="cartel-ventana-btn bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold py-2 sm:py-3 px-3 sm:px-4 rounded-lg text-center block transition-colors duration-200 text-sm sm:text-base"
        >
          comprar entradas
        </a>
      )}
    </div>
  )
}
