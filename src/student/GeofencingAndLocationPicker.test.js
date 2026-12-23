import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("AMS — Company Location Picker and 50m Attendance Geofencing Verification Suite", () => {
  const findModalPath = path.join(__dirname, "..", "components", "FindCoordinatesModal.jsx");
  const companyMgmtPath = path.join(__dirname, "..", "collegeAdmin", "CompanyManagement.jsx");
  const faceModalPath = path.join(__dirname, "FaceVerificationModal.jsx");

  const findModalCode = fs.readFileSync(findModalPath, "utf8");
  const companyMgmtCode = fs.readFileSync(companyMgmtPath, "utf8");
  const faceModalCode = fs.readFileSync(faceModalPath, "utf8");

  describe("1. FindCoordinatesModal Component Architecture & UX", () => {
    it("renders modal header with 'Find Coordinates' title and close button", () => {
      assert.ok(
        findModalCode.includes("Find Coordinates"),
        "Must render Find Coordinates title"
      );
      assert.ok(
        findModalCode.includes("id=\"find-coordinates-title\""),
        "Must have accessible title element"
      );
    });

    it("includes reference-matching instructions box", () => {
      assert.ok(
        findModalCode.includes("Enter an address, city, or landmark and click"),
        "Must instruct on address searching"
      );
      assert.ok(
        findModalCode.includes("click anywhere on the map"),
        "Must instruct on clicking the map"
      );
      assert.ok(
        findModalCode.includes("drag the marker"),
        "Must instruct on marker dragging"
      );
      assert.ok(
        findModalCode.includes("Use These Coordinates"),
        "Must instruct on applying coordinates"
      );
    });

    it("provides address search input with #map-address-input ID", () => {
      assert.ok(
        findModalCode.includes("id=\"map-address-input\""),
        "Must have address search input with id #map-address-input"
      );
    });

    it("provides interactive Google Maps container with #coordinate-map ID without Leaflet or OSM", () => {
      assert.ok(
        findModalCode.includes("id=\"coordinate-map\""),
        "Must render Google Maps container with id #coordinate-map"
      );
      assert.ok(
        findModalCode.includes("new window.google.maps.Map(") || findModalCode.includes("google.maps.Map"),
        "Must initialize Google Maps instance"
      );
      assert.ok(
        !findModalCode.includes("import L from \"leaflet\""),
        "Must completely remove Leaflet import"
      );
      assert.ok(
        !findModalCode.includes("openstreetmap.org"),
        "Must completely remove OpenStreetMap tiles and URLs"
      );
    });

    it("supports click-to-place and draggable markers", () => {
      assert.ok(
        findModalCode.includes("draggable: true"),
        "Marker must be draggable"
      );
      assert.ok(
        findModalCode.includes("marker.addListener(\"dragend\""),
        "Must listen to dragend event on marker"
      );
      assert.ok(
        findModalCode.includes("map.addListener(\"click\""),
        "Must listen to map click event to drop marker"
      );
    });

    it("includes result card with #coordinate-result ID, apply, copy and close buttons", () => {
      assert.ok(
        findModalCode.includes("id=\"coordinate-result\""),
        "Must render coordinate result card"
      );
      assert.ok(
        findModalCode.includes("Use These Coordinates"),
        "Must have 'Use These Coordinates' action"
      );
      assert.ok(
        findModalCode.includes("onClick={handleApply}"),
        "Apply button must invoke handleApply"
      );
      assert.ok(
        findModalCode.includes("onClick={handleCopy}"),
        "Copy button must invoke handleCopy"
      );
      assert.ok(
        findModalCode.includes("onClick={handleClear}"),
        "Clear button must invoke handleClear"
      );
    });

    it("implements Google Places Autocomplete and Google Geocoding with race condition safety", () => {
      assert.ok(
        findModalCode.includes("window.google.maps.places.Autocomplete"),
        "Must configure Google Places Autocomplete"
      );
      assert.ok(
        findModalCode.includes("window.google.maps.Geocoder"),
        "Must use Google Geocoder for forward and reverse geocoding"
      );
      assert.ok(
        findModalCode.includes("geocodeSeqRef"),
        "Must guard against geocoding race conditions with sequence counter"
      );
      assert.ok(
        findModalCode.includes("VITE_GOOGLE_MAPS_API_KEY"),
        "Must read API key from VITE_GOOGLE_MAPS_API_KEY environment variable"
      );
      assert.ok(
        !findModalCode.includes("nominatim.openstreetmap.org"),
        "Must completely remove Nominatim endpoints"
      );
    });

    it("configures Google Maps controls: Map/Satellite, Fullscreen, Street View and Nagpur default center", () => {
      assert.ok(
        findModalCode.includes("mapTypeControl: true"),
        "Must enable Map and Satellite toggle"
      );
      assert.ok(
        findModalCode.includes("fullscreenControl: true"),
        "Must enable fullscreen control"
      );
      assert.ok(
        findModalCode.includes("streetViewControl: true"),
        "Must enable Street View pegman control"
      );
      assert.ok(
        findModalCode.includes("DEFAULT_CENTER") && findModalCode.includes("21.1458") && findModalCode.includes("79.0882"),
        "Must default map center around Nagpur, Maharashtra"
      );
      assert.ok(
        findModalCode.includes("window.gm_authFailure"),
        "Must handle Google Maps API authentication failures gracefully"
      );
    });
  });

  describe("2. Company Management Coordinates Integration & Validation", () => {
    it("includes latitude and longitude in company form state and empty form", () => {
      assert.ok(
        companyMgmtCode.includes("latitude: \"\""),
        "EMPTY_FORM must contain latitude"
      );
      assert.ok(
        companyMgmtCode.includes("longitude: \"\""),
        "EMPTY_FORM must contain longitude"
      );
    });

    it("validates that latitude and longitude are provided together", () => {
      assert.ok(
        companyMgmtCode.includes("Both latitude and longitude must be provided together."),
        "Must enforce coordinate pair requirement"
      );
    });

    it("validates coordinate boundaries (-90 to 90 lat, -180 to 180 lon)", () => {
      assert.ok(
        companyMgmtCode.includes("lat < -90 || lat > 90"),
        "Must validate latitude range [-90, 90]"
      );
      assert.ok(
        companyMgmtCode.includes("lon < -180 || lon > 180"),
        "Must validate longitude range [-180, 180]"
      );
    });

    it("wires FindCoordinatesModal with isMapOpen state and selection handler", () => {
      assert.ok(
        companyMgmtCode.includes("<FindCoordinatesModal"),
        "Must render FindCoordinatesModal component"
      );
      assert.ok(
        companyMgmtCode.includes("isOpen={isMapOpen}"),
        "Must bind isOpen to isMapOpen state"
      );
      assert.ok(
        companyMgmtCode.includes("onSelectCoordinates={handleCoordinatesSelected}"),
        "Must pass coordinate selection handler"
      );
    });

    it("includes Latitude and Longitude in CSV export columns", () => {
      assert.ok(
        companyMgmtCode.includes("label: \"Latitude\""),
        "CSV export must include Latitude column"
      );
      assert.ok(
        companyMgmtCode.includes("label: \"Longitude\""),
        "CSV export must include Longitude column"
      );
    });

    it("transmits parsed numeric coordinates in company creation payload", () => {
      assert.ok(
        companyMgmtCode.includes("latitude: form.latitude ? parseFloat(form.latitude) : null"),
        "Payload must transmit parsed latitude"
      );
      assert.ok(
        companyMgmtCode.includes("longitude: form.longitude ? parseFloat(form.longitude) : null"),
        "Payload must transmit parsed longitude"
      );
    });
  });

  describe("3. Student Attendance Geolocation & 50m Geofencing Verification", () => {
    it("requests browser geolocation with high accuracy and strict timeout", () => {
      assert.ok(
        faceModalCode.includes("navigator.geolocation.getCurrentPosition"),
        "Must call navigator.geolocation.getCurrentPosition"
      );
      assert.ok(
        faceModalCode.includes("enableHighAccuracy: true"),
        "Must request high accuracy GPS"
      );
      assert.ok(
        faceModalCode.includes("maximumAge: 0"),
        "Must ensure zero cached location age"
      );
    });

    it("manages location acquisition state machine (idle, acquiring, ready, error)", () => {
      assert.ok(
        faceModalCode.includes("const [locationStatus, setLocationStatus] = useState(\"idle\")"),
        "Must initialize locationStatus state"
      );
      assert.ok(
        faceModalCode.includes("setLocationStatus(\"acquiring\")"),
        "Must transition to acquiring state"
      );
      assert.ok(
        faceModalCode.includes("setLocationStatus(\"ready\")"),
        "Must transition to ready state on GPS acquisition"
      );
      assert.ok(
        faceModalCode.includes("setLocationStatus(\"error\")"),
        "Must transition to error state on GPS failure"
      );
    });

    it("handles geolocation error conditions with user-friendly messages", () => {
      assert.ok(
        faceModalCode.includes("Please enable location permission to mark attendance."),
        "Must handle PERMISSION_DENIED (code 1)"
      );
      assert.ok(
        faceModalCode.includes("GPS signal timeout. Please try again in an open area."),
        "Must handle TIMEOUT (code 3)"
      );
    });

    it("accepts GPS accuracy up to 200 metres and rejects worse readings", () => {
      assert.ok(
        faceModalCode.includes("const MAX_GPS_ACCURACY_METRES = 200"),
        "Must configure the GPS accuracy threshold to 200m"
      );
      assert.ok(
        faceModalCode.includes("coords.accuracy > MAX_GPS_ACCURACY_METRES"),
        "Must enforce the configured 200m GPS accuracy threshold"
      );
      assert.ok(
        faceModalCode.includes("Your GPS accuracy is insufficient"),
        "Must notify user when accuracy exceeds 200m"
      );
    });

    it("transmits coordinates via formData, headers, and query parameters", () => {
      assert.ok(
        faceModalCode.includes("formData.append(\"latitude\", coords.latitude.toString())"),
        "Must append latitude to FormData"
      );
      assert.ok(
        faceModalCode.includes("formData.append(\"longitude\", coords.longitude.toString())"),
        "Must append longitude to FormData"
      );
      assert.ok(
        faceModalCode.includes("headers[\"X-Latitude\"] = coords.latitude.toString()"),
        "Must include X-Latitude header"
      );
      assert.ok(
        faceModalCode.includes("headers[\"X-Longitude\"] = coords.longitude.toString()"),
        "Must include X-Longitude header"
      );
      assert.ok(
        faceModalCode.includes("url.searchParams.set(\"latitude\", coords.latitude.toString())"),
        "Must include latitude query parameter"
      );
    });

    it("displays live visual location badge in modal UI", () => {
      assert.ok(
        faceModalCode.includes("Acquiring GPS location..."),
        "Must render acquiring state message"
      );
      assert.ok(
        faceModalCode.includes("GPS Acquired:"),
        "Must render GPS acquired badge"
      );
      assert.ok(
        faceModalCode.includes("Refresh GPS"),
        "Must provide a Refresh GPS action"
      );
      assert.ok(
        faceModalCode.includes("Retry Location"),
        "Must provide a Retry Location action"
      );
    });

    it("surfaces authoritative backend geofence rejections (HTTP 403 & 400)", () => {
      assert.ok(
        faceModalCode.includes("You are outside the permitted 50-metre attendance area."),
        "Must surface 50-metre geofence violation error"
      );
      assert.ok(
        faceModalCode.includes("res.status === 403"),
        "Must handle HTTP 403 status code"
      );
      assert.ok(
        faceModalCode.includes("res.status === 400"),
        "Must handle HTTP 400 status code"
      );
    });
  });
});
