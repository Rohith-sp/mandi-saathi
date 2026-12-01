"use client"

import "leaflet/dist/leaflet.css"
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet"
import type { MapPoint } from "./data"

export function LeafletMap({ villages, mandis }: { villages: MapPoint[]; mandis: MapPoint[] }) {
  const all = [...villages, ...mandis]
  const lat = all.reduce((s, p) => s + p.lat, 0) / all.length
  const lng = all.reduce((s, p) => s + p.lng, 0) / all.length
  return (
    <MapContainer center={[lat, lng]} zoom={9} scrollWheelZoom={false} className="h-[420px] w-full rounded-card">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {mandis.map((p) => (
        <CircleMarker key={`m-${p.id}`} center={[p.lat, p.lng]} radius={7} pathOptions={{ color: "#B45309", fillColor: "#B45309", fillOpacity: 0.8 }}>
          <Popup>{p.label} (mandi), {p.detail}</Popup>
        </CircleMarker>
      ))}
      {villages.map((p) => (
        <CircleMarker key={`v-${p.id}`} center={[p.lat, p.lng]} radius={9} pathOptions={{ color: "#166534", fillColor: "#166534", fillOpacity: 0.7 }}>
          <Popup>{p.label}: {p.detail}</Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
