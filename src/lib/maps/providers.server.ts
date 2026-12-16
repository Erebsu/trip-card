import "server-only";
import { AmapGeocodingProvider, AmapPlaceSearchProvider, AmapRoutingProvider } from "./amap-server";
import type { MapRegion } from "./coords";
import { mapServerEnv } from "./env.server";
import type { GeocodingProvider, PlaceSearchProvider, RoutingProvider } from "./types";

export function getPlaceSearchProvider(region: MapRegion): PlaceSearchProvider | null {
  const { amapWebServiceKey } = mapServerEnv();
  if (region === "cn") {
    return amapWebServiceKey ? new AmapPlaceSearchProvider(amapWebServiceKey) : null;
  }
  // International search provider can be plugged in here once configured.
  return null;
}

export function getGeocodingProvider(region: MapRegion): GeocodingProvider | null {
  const { amapWebServiceKey } = mapServerEnv();
  if (region === "cn") {
    return amapWebServiceKey ? new AmapGeocodingProvider(amapWebServiceKey) : null;
  }
  return null;
}

export function getRoutingProvider(region: MapRegion): RoutingProvider | null {
  const { amapWebServiceKey } = mapServerEnv();
  if (region === "cn") {
    return amapWebServiceKey ? new AmapRoutingProvider(amapWebServiceKey) : null;
  }
  // International routing provider (e.g. OpenRouteService / GraphHopper) plugs in here.
  return null;
}
