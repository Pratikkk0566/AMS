import { useEffect, useRef, useState, useCallback } from "react";

// Default coordinate center: Nagpur, Maharashtra, India
const DEFAULT_CENTER = { lat: 21.1458, lng: 79.0882 };
const DEFAULT_ZOOM_CITY = 12;
const DEFAULT_ZOOM_PIN = 16;

/**
 * Interactive Google Maps GPS Coordinate Picker Modal for Company Location.
 * Completely replaces the Leaflet/OSM picker with real Google Maps, Google Places
 * Autocomplete, and Google Geocoding API forward/reverse geocoding.
 */
export default function FindCoordinatesModal({
  isOpen,
  onClose,
  onSelectCoordinates,
  initialLatitude = null,
  initialLongitude = null,
  initialAddress = "",
}) {
  const mapContainerRef = useRef(null);
  const inputRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const autocompleteRef = useRef(null);
  const geocodeSeqRef = useRef(0);

  const [searchQuery, setSearchQuery] = useState(initialAddress || "");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedCoords, setSelectedCoords] = useState(
    initialLatitude && initialLongitude
      ? { lat: parseFloat(initialLatitude), lng: parseFloat(initialLongitude) }
      : null
  );
  const [formattedAddress, setFormattedAddress] = useState(initialAddress || "");
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Google Maps SDK loading state
  const [mapsLoaded, setMapsLoaded] = useState(false);
  const [mapError, setMapError] = useState("");

  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const isKeyConfigured = Boolean(apiKey);

  // Synchronize initial props when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialLatitude && initialLongitude) {
        setSelectedCoords({
          lat: parseFloat(initialLatitude),
          lng: parseFloat(initialLongitude),
        });
      }
      setFormattedAddress(initialAddress || "");
      setSearchQuery(initialAddress || "");
      setSearchError("");
    }
  }, [isOpen, initialLatitude, initialLongitude, initialAddress]);

  // Close with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Reverse geocoding helper via Google Geocoder with race condition protection
  const reverseGeocode = useCallback((lat, lng) => {
    const currentSeq = ++geocodeSeqRef.current;
    if (!window.google?.maps?.Geocoder) return;

    try {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        // Drop response if a newer selection occurred while waiting
        if (currentSeq !== geocodeSeqRef.current) return;

        if (status === "OK" && results && results[0]) {
          setFormattedAddress(results[0].formatted_address);
        }
      });
    } catch {
      // Ignore geocoder error gracefully
    }
  }, []);

  // Place or move marker on Google Map
  const placeMarker = useCallback((lat, lng, shouldReverseGeocode = true) => {
    setSelectedCoords({ lat, lng });

    if (mapInstanceRef.current && window.google?.maps) {
      const latLng = new window.google.maps.LatLng(lat, lng);

      if (!markerRef.current) {
        const marker = new window.google.maps.Marker({
          position: latLng,
          map: mapInstanceRef.current,
          draggable: true,
          title: "Selected Company Location",
          animation: window.google.maps.Animation.DROP,
        });

        marker.addListener("dragend", (e) => {
          const newLat = e.latLng.lat();
          const newLng = e.latLng.lng();
          setSelectedCoords({ lat: newLat, lng: newLng });
          reverseGeocode(newLat, newLng);
        });

        markerRef.current = marker;
      } else {
        markerRef.current.setPosition(latLng);
        markerRef.current.setMap(mapInstanceRef.current);
      }

      mapInstanceRef.current.panTo(latLng);
      if (mapInstanceRef.current.getZoom() < 15) {
        mapInstanceRef.current.setZoom(16);
      }
    }

    if (shouldReverseGeocode) {
      reverseGeocode(lat, lng);
    }
  }, [reverseGeocode]);

  // Load Google Maps JavaScript API script
  useEffect(() => {
    if (!isOpen) return;

    if (!isKeyConfigured) {
      setMapError(
        "Google Maps API key is not configured. Please set VITE_GOOGLE_MAPS_API_KEY in AMS/.env.local to enable interactive Google Maps, Google Places Autocomplete, and Geocoding."
      );
      return;
    }

    setMapError("");

    // If already loaded on window
    if (window.google?.maps?.places) {
      setMapsLoaded(true);
      return;
    }

    // Handle authentication failure hook from Google Maps
    window.gm_authFailure = () => {
      setMapError(
        "Google Maps authentication failed. Please verify that your API key is valid, has billing enabled, and has Maps JavaScript API, Places API, and Geocoding API activated in Google Cloud Console."
      );
    };

    const existingScript = document.getElementById("google-maps-script");
    if (!existingScript) {
      const script = document.createElement("script");
      script.id = "google-maps-script";
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        apiKey
      )}&libraries=places,geometry&loading=async&callback=__amsGoogleMapsInit`;
      script.async = true;
      script.defer = true;

      window.__amsGoogleMapsInit = () => {
        setMapsLoaded(true);
      };

      script.onerror = () => {
        setMapError(
          "Failed to load Google Maps JavaScript API. Please check your network connection or API key restrictions."
        );
      };

      document.head.appendChild(script);
    } else {
      if (window.google?.maps) {
        setMapsLoaded(true);
      } else {
        window.__amsGoogleMapsInit = () => {
          setMapsLoaded(true);
        };
      }
    }
  }, [isOpen, apiKey, isKeyConfigured]);

  // Initialize or re-center Google Map when modal opens and script is ready
  useEffect(() => {
    if (!isOpen || !mapsLoaded || !mapContainerRef.current || !window.google?.maps) {
      return;
    }

    const hasInitial = initialLatitude && initialLongitude;
    const center = hasInitial
      ? { lat: parseFloat(initialLatitude), lng: parseFloat(initialLongitude) }
      : DEFAULT_CENTER;
    const zoom = hasInitial ? DEFAULT_ZOOM_PIN : DEFAULT_ZOOM_CITY;

    if (!mapInstanceRef.current) {
      const map = new window.google.maps.Map(mapContainerRef.current, {
        center,
        zoom,
        mapTypeControl: true,
        mapTypeControlOptions: {
          position: window.google.maps.ControlPosition.TOP_LEFT,
          style: window.google.maps.MapTypeControlStyle.HORIZONTAL_BAR,
        },
        fullscreenControl: true,
        fullscreenControlOptions: {
          position: window.google.maps.ControlPosition.RIGHT_TOP,
        },
        zoomControl: true,
        streetViewControl: true,
        rotateControl: true,
        scaleControl: true,
      });

      map.addListener("click", (e) => {
        const lat = e.latLng.lat();
        const lng = e.latLng.lng();
        placeMarker(lat, lng, true);
      });

      mapInstanceRef.current = map;

      if (hasInitial) {
        placeMarker(center.lat, center.lng, false);
      }
    } else {
      window.google.maps.event.trigger(mapInstanceRef.current, "resize");
      if (hasInitial) {
        mapInstanceRef.current.setCenter(center);
      }
    }

    // Attach Google Places Autocomplete to the search input
    if (inputRef.current && window.google.maps.places?.Autocomplete && !autocompleteRef.current) {
      try {
        const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
          fields: ["geometry", "formatted_address", "name"],
        });
        autocomplete.bindTo("bounds", mapInstanceRef.current);

        autocomplete.addListener("place_changed", () => {
          const place = autocomplete.getPlace();
          if (!place || !place.geometry || !place.geometry.location) {
            return;
          }
          const lat = place.geometry.location.lat();
          const lng = place.geometry.location.lng();
          const addr = place.formatted_address || place.name || "";
          setSearchQuery(addr);
          setFormattedAddress(addr);
          setSearchError("");
          placeMarker(lat, lng, false);
        });

        autocompleteRef.current = autocomplete;
      } catch {
        // Fail gracefully if autocomplete setup encounters issues
      }
    }

    return () => {
      // Map cleanup on unmount or close
    };
  }, [isOpen, mapsLoaded, initialLatitude, initialLongitude, placeMarker]);

  // Clean up marker when modal closes
  useEffect(() => {
    if (!isOpen) {
      if (markerRef.current) {
        markerRef.current.setMap(null);
        markerRef.current = null;
      }
      mapInstanceRef.current = null;
      autocompleteRef.current = null;
    }
  }, [isOpen]);

  // Handle address geocoding search
  const handleSearch = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const query = searchQuery.trim();
    if (!query) {
      setSearchError("Please enter an address or landmark to search.");
      return;
    }

    setSearching(true);
    setSearchError("");

    // Check if user manually pasted coordinates "lat, lng"
    const coordMatch = query.match(/^\s*(-?\d+(\.\d+)?)\s*,\s*(-?\d+(\.\d+)?)\s*$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[3]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        placeMarker(lat, lng, true);
        setSearching(false);
        return;
      }
    }

    // Use Google Geocoder if available
    if (window.google?.maps?.Geocoder) {
      try {
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode({ address: query }, (results, status) => {
          setSearching(false);
          if (status === "OK" && results && results.length > 0) {
            const first = results[0];
            const lat = first.geometry.location.lat();
            const lng = first.geometry.location.lng();
            placeMarker(lat, lng, false);
            setFormattedAddress(first.formatted_address);
            setSearchError("");
          } else if (status === "ZERO_RESULTS") {
            setSearchError(`No locations found for "${query}". Try clicking directly on the map.`);
          } else {
            setSearchError(`Search could not be completed (${status}). Try clicking directly on the map.`);
          }
        });
      } catch (err) {
        setSearching(false);
        setSearchError(err.message || "Failed to search location.");
      }
      return;
    }

    // Fallback if Google Maps is not loaded (e.g. key missing)
    setSearching(false);
    if (!isKeyConfigured) {
      setSearchError(
        "Google Maps API key is not configured. Enter coordinates directly (e.g. 21.1458, 79.0882) or configure VITE_GOOGLE_MAPS_API_KEY."
      );
    } else {
      setSearchError("Google Maps Geocoding service is currently unavailable.");
    }
  };

  const handleClear = () => {
    setSearchQuery("");
    setSearchError("");
    setSelectedCoords(null);
    setFormattedAddress("");
    if (markerRef.current) {
      markerRef.current.setMap(null);
      markerRef.current = null;
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setCenter(DEFAULT_CENTER);
      mapInstanceRef.current.setZoom(DEFAULT_ZOOM_CITY);
    }
  };

  const handleApply = () => {
    if (!selectedCoords) return;
    onSelectCoordinates({
      latitude: selectedCoords.lat,
      longitude: selectedCoords.lng,
      address: formattedAddress,
    });
    onClose();
  };

  const handleCopy = () => {
    if (!selectedCoords) return;
    const str = `${selectedCoords.lat.toFixed(7)}, ${selectedCoords.lng.toFixed(7)}`;
    navigator.clipboard?.writeText(str);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="find-coordinates-title"
        className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#007bff] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <h2 id="find-coordinates-title" className="text-lg font-bold tracking-tight">
              Find Coordinates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-2xl font-light leading-none text-white/90 transition hover:bg-white/20 hover:text-white"
          >
            &times;
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="rounded-r-lg border-l-4 border-[#17a2b8] bg-[#e8f4f8] p-3.5 text-xs text-[#0c5460]">
            <ul className="list-inside list-disc space-y-1">
              <li>
                Enter an address, city, or landmark and click <strong>&quot;Find Coordinates&quot;</strong>
              </li>
              <li>
                Or <strong>click anywhere on the map</strong> to drop a marker at that location
              </li>
              <li>
                You can also <strong>drag the marker</strong> to fine-tune the exact location
              </li>
              <li>
                Click <strong>&quot;Use These Coordinates&quot;</strong> to apply them to the form
              </li>
            </ul>
          </div>

          {/* API Key Missing or Authentication Failure Alert */}
          {mapError && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 shadow-sm">
              <div className="flex items-start gap-2">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <div className="space-y-1">
                  <div className="font-semibold">Google Maps Configuration Required</div>
                  <div>{mapError}</div>
                  <div className="font-mono text-[11px] text-amber-800">
                    Required APIs: Maps JavaScript API, Places API, Geocoding API
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Search Controls */}
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                id="map-address-input"
                type="text"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20"
                placeholder="Enter address, area, or landmark to search on map..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                id="find-coordinates-submit-btn"
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#007bff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {searching ? (
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                )}
                <span>Find Coordinates</span>
              </button>
              <button
                id="find-coordinates-clear-btn"
                type="button"
                onClick={handleClear}
                className="rounded-lg bg-[#6c757d] px-3.5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-600"
              >
                Clear
              </button>
            </div>
          </form>

          {searchError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
              {searchError}
            </div>
          )}

          {/* Map Container */}
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-inner">
            <div
              id="coordinate-map"
              ref={mapContainerRef}
              style={{ height: "420px", minHeight: "400px", width: "100%" }}
              className="z-0"
            >
              {!mapsLoaded && (
                <div
                  className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-slate-500 cursor-pointer"
                  onClick={() => {
                    // Allow manual selection fallback if clicked when key is absent
                    placeMarker(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng, false);
                    setFormattedAddress("Nagpur, Maharashtra, India (Default Center)");
                  }}
                >
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                    </svg>
                  </div>
                  <div className="text-sm font-semibold text-slate-700">Google Maps Container</div>
                  <div className="mt-1 text-xs max-w-md text-slate-500">
                    {isKeyConfigured
                      ? "Loading Google Maps platform..."
                      : "Configure VITE_GOOGLE_MAPS_API_KEY in .env.local to load interactive Google Maps and Places search, or click here to use the default coordinates."}
                  </div>
                </div>
              )}
            </div>
          </div>

          {selectedCoords && (
            <div
              id="coordinate-result"
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    <span>Coordinates Found:</span>
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold tracking-tight text-emerald-700">
                    {selectedCoords.lat.toFixed(7)}, {selectedCoords.lng.toFixed(7)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="find-coordinates-use-btn"
                    type="button"
                    onClick={handleApply}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#28a745] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2.5"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <span>Use These Coordinates</span>
                  </button>

                  <button
                    id="find-coordinates-copy-btn"
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#007bff] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-blue-600"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                      />
                    </svg>
                    <span>{copyFeedback ? "Copied!" : "Copy"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-[#6c757d] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-600"
                  >
                    Close
                  </button>
                </div>
              </div>

              {formattedAddress && (
                <div className="mt-2.5 rounded-lg border border-[#ffeeba] bg-[#fff3cd] px-3 py-2 text-xs text-[#856404]">
                  <strong>Address:</strong> {formattedAddress}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
