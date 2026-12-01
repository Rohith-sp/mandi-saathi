"use client"

import dynamic from "next/dynamic"
import type { MapPoint } from "./data"

const LeafletMap = dynamic(() => import("./leaflet-map").then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-card bg-section" />,
})

export function MapView(props: { villages: MapPoint[]; mandis: MapPoint[] }) {
  return <LeafletMap {...props} />
}
