import React from "react"

export function LoadScript({ children }: { children?: React.ReactNode; googleMapsApiKey?: string; [key: string]: any }) {
  return <>{children}</>
}

export function GoogleMap({
  children,
  mapContainerStyle,
  center,
}: {
  children?: React.ReactNode
  mapContainerStyle?: React.CSSProperties
  center?: { lat: number; lng: number }
  [key: string]: any
}) {
  return (
    <div
      style={mapContainerStyle}
      className="flex flex-col items-center justify-center rounded-md border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground"
    >
      <p className="font-medium text-foreground">Map preview unavailable</p>
      {center && (
        <p className="mt-1">
          {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
        </p>
      )}
      {children}
    </div>
  )
}

export function Marker(_props: any) {
  return null
}

export default { LoadScript, GoogleMap, Marker }
