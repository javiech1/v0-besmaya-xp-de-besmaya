"use client"
import { ConcertListPage } from "@/components/ConcertListPage"
import { GIRA_DE_NADIE, ordenarPorFecha } from "@/lib/conciertos"

// La gira ya terminó: lista fija, en orden cronológico y siempre sin venta.
const BOLOS = ordenarPorFecha(GIRA_DE_NADIE)

export default function GiraDeNadiePage() {
  return (
    <ConcertListPage
      title="LA GIRA DE NADIE"
      taskbarLabel="La gira de Nadie"
      conciertos={BOLOS}
      pasados
      intro={
        <div className="gira-terminada-aviso">
          <p className="gira-terminada-titulo">La gira de Nadie se ha acabado</p>
          <p className="gira-terminada-sub">{BOLOS.length} conciertos entre salas y festis. Gracias por venir.</p>
        </div>
      }
    />
  )
}
