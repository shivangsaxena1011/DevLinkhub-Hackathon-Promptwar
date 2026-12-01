"use client";

import React, { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

interface Asset {
  id: string;
  asset_code: string;
  name: string;
  asset_type: string;
  block_code: string;
  department_code: string;
  lat: number;
  lon: number;
  status: string;
  health_score: number;
}

function Recenter({ lat, lon }: { lat: number; lon: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lon], 12);
    const invalidate = () => map.invalidateSize();
    const t = setTimeout(invalidate, 180);
    window.addEventListener("resize", invalidate);
    const container = map.getContainer();
    const observer =
      typeof ResizeObserver !== "undefined" && container ? new ResizeObserver(invalidate) : null;
    if (observer && container) {
      observer.observe(container);
    }
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", invalidate);
      observer?.disconnect();
    };
  }, [lat, lon, map]);
  return null;
}

export default function LeafletAssetMap({
  assets,
  edges,
}: {
  assets: Asset[];
  edges: { id: string; source: string; target: string }[];
}) {
  if (!assets.length) return null;
  const center = [assets[0].lat, assets[0].lon] as [number, number];
  const byId = Object.fromEntries(assets.map((a) => [a.id, a]));

  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-slate-800">
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} className="h-full w-full z-0">
        <Recenter lat={center[0]} lon={center[1]} />
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="leaflet-dark-tiles"
        />
        {edges.map((e) => {
          const s = byId[e.source];
          const t = byId[e.target];
          if (!s || !t) return null;
          return (
            <Polyline
              key={e.id}
              positions={[
                [s.lat, s.lon],
                [t.lat, t.lon],
              ]}
              pathOptions={{ color: "#14B8A6", weight: 2, dashArray: "5 5", opacity: 0.75 }}
            />
          );
        })}
        {assets.map((a) => {
          const color = a.status === "failed" ? "#F43F5E" : a.status === "degraded" ? "#F59E0B" : "#10B981";
          return (
            <CircleMarker
              key={a.id}
              center={[a.lat, a.lon]}
              radius={10}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.7, weight: 2 }}
            >
              <Popup>
                <div className="text-xs text-slate-900">
                  <div className="font-bold">{a.name}</div>
                  <div>{a.asset_code} · {a.department_code}</div>
                  <div>Status: <strong>{a.status}</strong> ({a.health_score}/100)</div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
