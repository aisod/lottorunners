import { useMemo } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type { MapPoint } from "../data";
import { Body } from "../ui";

type MapProps = {
  height?: number;
  center: MapPoint;
  destination?: MapPoint;
  onPick?: (point: MapPoint) => void;
  runners: { point: MapPoint }[];
};

// Project coordinates into OpenStreetMap's tile grid.
function tilePosition(point: MapPoint) {
  const scale = 2 ** 15;
  const latitude = (point.lat * Math.PI) / 180;
  return {
    x: ((point.lng + 180) / 360) * scale,
    y: ((1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2) * scale,
  };
}

function mapDocument({ center, runners, destination }: MapProps) {
  const origin = tilePosition(center);
  const left = Math.floor(origin.x) - 2;
  const top = Math.floor(origin.y) - 2;
  const tiles: string[] = [];
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 5; column++) {
      tiles.push(`<image x="${column * 256}" y="${row * 256}" width="256" height="256"
        href="https://tile.openstreetmap.org/15/${left + column}/${top + row}.png"/>`);
    }
  }
  function marker(point: MapPoint, color: string) {
    const { x, y } = tilePosition(point);
    return `<circle cx="${(x - left) * 256}" cy="${(y - top) * 256}" r="9" fill="${color}" stroke="white" stroke-width="3"/>`;
  }
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4">
    <style>body{margin:0;background:#e5ecf0}svg{display:block}small{position:fixed;top:0;right:0;background:white;padding:3px;font:12px sans-serif}</style>
    </head><body><svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1280">
    ${tiles.join("")}${runners.map((r) => marker(r.point, "#0F172A")).join("")}${marker(center, "#2563EB")}${destination ? marker(destination, "#F59E0B") : ""}
    </svg><small>© OpenStreetMap contributors</small>
    <script>window.scrollTo(${(origin.x - left) * 256} - innerWidth/2, ${(origin.y - top) * 256} - innerHeight/2);
    document.querySelector("svg").addEventListener("click", e => {
      const x = ${left} + e.pageX/256, y = ${top} + e.pageY/256;
      window.ReactNativeWebView?.postMessage(JSON.stringify({lat: Math.atan(Math.sinh(Math.PI*(1-2*y/32768)))*180/Math.PI, lng:x/32768*360-180}));
    });</script></body></html>`;
}

export function Map({ center, runners, destination, onPick, height = 320 }: MapProps) {
  const source = useMemo(
    () => ({ html: mapDocument({ center, runners, destination }) }),
    [center, runners, destination],
  );
  return (
    <View style={{ height, overflow: "hidden", borderRadius: 12 }}>
      <WebView
        source={source}
        onMessage={
          onPick
            ? (event: WebViewMessageEvent) => {
                try {
                  const p = JSON.parse(event.nativeEvent.data);
                  if (
                    Number.isFinite(p.lat) &&
                    Math.abs(p.lat) <= 85 &&
                    Number.isFinite(p.lng) &&
                    Math.abs(p.lng) <= 180
                  )
                    onPick({ lat: p.lat, lng: p.lng });
                } catch {
                  /* Ignore invalid map events. */
                }
              }
            : undefined
        }
        originWhitelist={["about:blank"]}
        geolocationEnabled={false}
        accessibilityLabel="Windhoek map with pickup and nearby runners"
        renderError={() => <Body>Map unavailable.</Body>}
      />
    </View>
  );
}
