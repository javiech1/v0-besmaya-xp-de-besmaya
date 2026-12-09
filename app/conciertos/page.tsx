"use client"
import { ConcertListPage } from "@/components/ConcertListPage"
import { PROXIMOS_CONCIERTOS, proximos } from "@/lib/conciertos"

export default function ConciertosPage() {
  return (
    <ConcertListPage
      title="CONCIERTOS"
      taskbarLabel="Conciertos"
      conciertos={proximos(PROXIMOS_CONCIERTOS)}
      vacio={<p className="text-gray-600 text-sm sm:text-base italic text-center py-6">Pronto más fechas</p>}
    />
  )
}
