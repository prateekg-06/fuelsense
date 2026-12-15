import { getCurrentLocation } from './location.js';
import { fetchNearbyStations } from './stations.js';
import { fetchStationRoutes, fetchRouteGeometry } from './routing.js';
import {
  DEFAULT_SAFETY_FACTOR,
  calculateFuelRequired,
  isStationFeasible,
  validateFeasibilityInput,
} from './feasibility.js';
import { simulateQueue, estimateWait } from './queue.js';
import {
  calculateTotalExpectedTime,
  rankStations,
  explainRecommendation,
} from './ranking.js';

const statusBanner = document.getElementById('status-banner');
const statusMessage = document.getElementById('status-message');
const retryBtn = document.getElementById('retry-btn');
const vehicleForm = document.getElementById('vehicle-form');
const mileageInput = document.getElementById('mileage');
const fuelInput = document.getElementById('remaining-fuel');
const safetyInput = document.getElementById('safety-factor');
const formError = document.getElementById('form-error');
const findBtn = document.getElementById('find-btn');

const recommendationSection = document.getElementById('recommendation-section');
const recName = document.getElementById('rec-name');
const recExplanation = document.getElementById('rec-explanation');
const recDistance = document.getElementById('rec-distance');
const recTravel = document.getElementById('rec-travel');
const recFuel = document.getElementById('rec-fuel');
const recQueue = document.getElementById('rec-queue');
const recWait = document.getElementById('rec-wait');
const recConfidence = document.getElementById('rec-confidence');

const resultsSection = document.getElementById('results-section');
const resultsTbody = document.getElementById('results-tbody');

let userLocation = null;
let stations = [];
let map = null;
let userMarker = null;
let stationMarkers = [];
let routeLayer = null;

/**
 * Escapes HTML special characters in untrusted text (e.g. OpenStreetMap names).
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function setStatus(message, { isError = false, showRetry = false } = {}) {
  statusMessage.textContent = message;
  statusBanner.classList.toggle('is-error', isError);
  retryBtn.hidden = !showRetry;
}

function formatNumber(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals);
}

function ensureMap(location) {
  const L = globalThis.L;
  if (!L) {
    return;
  }

  if (!map) {
    map = L.map('map').setView([location.latitude, location.longitude], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
  } else {
    map.setView([location.latitude, location.longitude], 13);
  }
}

function clearRouteLayer() {
  if (routeLayer && map) {
    map.removeLayer(routeLayer);
    routeLayer = null;
  }
}

function renderMapMarkers(location, stationList, recommendedStationId = null) {
  const L = globalThis.L;
  if (!L || !map) {
    return;
  }

  if (userMarker) {
    map.removeLayer(userMarker);
  }
  for (const marker of stationMarkers) {
    map.removeLayer(marker);
  }
  stationMarkers = [];

  userMarker = L.circleMarker([location.latitude, location.longitude], {
    radius: 8,
    color: '#1d4ed8',
    fillColor: '#3b82f6',
    fillOpacity: 0.9,
    weight: 2,
  })
    .addTo(map)
    .bindPopup('<strong>Your location</strong>');

  for (const station of stationList) {
    const isRecommended = station.id === recommendedStationId;
    const marker = L.circleMarker([station.latitude, station.longitude], {
      radius: isRecommended ? 10 : 7,
      color: isRecommended ? '#065f46' : '#475569',
      fillColor: isRecommended ? '#10b981' : '#94a3b8',
      fillOpacity: 0.9,
      weight: isRecommended ? 3 : 2,
    }).addTo(map);

    const safeName = escapeHtml(station.name);
    const safeBrand = station.brand ? `<br>${escapeHtml(station.brand)}` : '';
    const label = isRecommended
      ? `<strong>${safeName}</strong> (Recommended)${safeBrand}`
      : `<strong>${safeName}</strong>${safeBrand}`;
    marker.bindPopup(label);

    if (isRecommended) {
      marker.bringToFront();
      marker.openPopup();
    }

    stationMarkers.push(marker);
  }
}

function drawRouteLine(latLngs) {
  const L = globalThis.L;
  if (!L || !map || !Array.isArray(latLngs) || latLngs.length === 0) {
    return;
  }
  clearRouteLayer();
  routeLayer = L.polyline(latLngs, {
    color: '#0f766e',
    weight: 5,
    opacity: 0.85,
  }).addTo(map);
  map.fitBounds(routeLayer.getBounds(), { padding: [30, 30] });
}

function renderRecommendation(winner, explanation, remainingFuel) {
  recName.textContent = winner.name;
  recExplanation.textContent = explanation;
  recDistance.textContent = `${formatNumber(winner.roadDistanceKm, 2)} km`;
  recTravel.textContent = `${formatNumber(winner.travelTimeMinutes, 1)} min`;
  recFuel.textContent = `${formatNumber(winner.fuelRequired, 2)} L / ${formatNumber(remainingFuel, 2)} L`;
  recQueue.textContent = `${winner.queue.vehiclesWaiting} waiting, ${winner.queue.activeBays} bays`;
  recWait.textContent = `${formatNumber(winner.waitTimeMinutes, 1)} min`;
  recConfidence.textContent = winner.queue.confidence;
  recommendationSection.hidden = false;
}

function renderComparisonTable(evaluatedStations, recommendedId) {
  resultsTbody.innerHTML = '';

  const rowsHtml = evaluatedStations
    .map((station) => {
      const isRecommended = station.id === recommendedId;
      const rowClasses = [];
      if (isRecommended) {
        rowClasses.push('row-recommended');
      } else if (!station.routeAvailable || !station.feasible) {
        rowClasses.push('row-infeasible');
      }

      let feasibleText;
      if (!station.routeAvailable) {
        feasibleText = 'No route found';
      } else if (!station.feasible) {
        feasibleText = 'Not reachable with remaining fuel';
      } else {
        feasibleText = 'Yes';
      }

      const roadText = station.routeAvailable
        ? formatNumber(station.roadDistanceKm, 2)
        : 'No route found';
      const travelText = station.routeAvailable
        ? formatNumber(station.travelTimeMinutes, 1)
        : '—';
      const waitText =
        station.waitTimeMinutes !== null
          ? formatNumber(station.waitTimeMinutes, 1)
          : 'Unavailable';
      const totalText =
        station.totalTimeMinutes !== null
          ? formatNumber(station.totalTimeMinutes, 1)
          : '—';

      return `<tr class="${rowClasses.join(' ')}">
        <td>${escapeHtml(station.name)}</td>
        <td>${roadText}</td>
        <td>${travelText}</td>
        <td>${station.queue.vehiclesWaiting}</td>
        <td>${station.queue.activeBays}</td>
        <td>${waitText}</td>
        <td>${totalText}</td>
        <td>${escapeHtml(feasibleText)}</td>
      </tr>`;
    })
    .join('');

  resultsTbody.innerHTML = rowsHtml;
  resultsSection.hidden = false;
}

async function loadLocationAndStations() {
  findBtn.disabled = true;
  recommendationSection.hidden = true;
  resultsSection.hidden = true;
  clearRouteLayer();
  setStatus('Detecting your location…');

  try {
    userLocation = await getCurrentLocation();
  } catch (error) {
    setStatus(error.message, { isError: true, showRetry: true });
    return;
  }

  ensureMap(userLocation);
  setStatus('Loading nearby fuel stations…');

  try {
    stations = await fetchNearbyStations(
      userLocation.latitude,
      userLocation.longitude,
    );
  } catch (error) {
    renderMapMarkers(userLocation, []);
    setStatus(error.message, { isError: true, showRetry: true });
    return;
  }

  renderMapMarkers(userLocation, stations);

  if (stations.length === 0) {
    setStatus('No fuel stations were found nearby.', {
      isError: true,
      showRetry: true,
    });
    return;
  }

  findBtn.disabled = false;
  setStatus(
    `Found ${stations.length} nearby fuel station${stations.length === 1 ? '' : 's'}. Enter your vehicle details to find the best station.`,
  );
}

async function handleFormSubmit(event) {
  event.preventDefault();
  formError.hidden = true;
  formError.textContent = '';

  if (!userLocation || stations.length === 0) {
    setStatus('Location and nearby stations must be loaded first.', {
      isError: true,
      showRetry: true,
    });
    return;
  }

  const mileage =
    mileageInput.value.trim() === '' ? Number.NaN : Number(mileageInput.value);
  const remainingFuel =
    fuelInput.value.trim() === '' ? Number.NaN : Number(fuelInput.value);
  const safetyFactor =
    safetyInput.value.trim() === ''
      ? DEFAULT_SAFETY_FACTOR
      : Number(safetyInput.value);

  const validationMessage = validateFeasibilityInput({
    mileage,
    remainingFuel,
    safetyFactor,
  });

  if (validationMessage) {
    formError.textContent = validationMessage;
    formError.hidden = false;
    return;
  }

  findBtn.disabled = true;
  clearRouteLayer();
  setStatus('Calculating road distances and evaluating stations…');

  let routedStations;
  try {
    routedStations = await fetchStationRoutes(userLocation, stations);
  } catch (error) {
    setStatus(error.message, { isError: true });
    findBtn.disabled = false;
    return;
  }

  const now = new Date();
  const evaluatedStations = routedStations.map((station) => {
    const queue = simulateQueue(station.id, now);
    const feasible = station.routeAvailable
      ? isStationFeasible(
          station.roadDistanceKm,
          mileage,
          remainingFuel,
          safetyFactor,
        )
      : false;
    const fuelRequired = station.routeAvailable
      ? calculateFuelRequired(station.roadDistanceKm, mileage)
      : null;
    const waitTimeMinutes = estimateWait(
      queue.vehiclesWaiting,
      queue.activeBays,
      queue.averageServiceTime,
    );
    const totalTimeMinutes =
      station.routeAvailable && feasible
        ? calculateTotalExpectedTime(station.travelTimeMinutes, waitTimeMinutes)
        : null;

    return {
      ...station,
      queue,
      feasible,
      fuelRequired,
      waitTimeMinutes,
      totalTimeMinutes,
    };
  });

  const ranked = rankStations(evaluatedStations);
  const winner = ranked[0] ?? null;

  renderComparisonTable(evaluatedStations, winner ? winner.id : null);
  renderMapMarkers(userLocation, evaluatedStations, winner ? winner.id : null);

  if (!winner) {
    recommendationSection.hidden = true;
    const anyReachable = evaluatedStations.some(
      (s) => s.routeAvailable && s.feasible,
    );
    if (!anyReachable) {
      setStatus('No fuel station is reachable with your remaining fuel.', {
        isError: true,
      });
    } else {
      setStatus(
        'Reachable stations were found, but queue wait times are currently unavailable.',
        { isError: true },
      );
    }
    findBtn.disabled = false;
    return;
  }

  const explanation = explainRecommendation(ranked, evaluatedStations);
  renderRecommendation(winner, explanation, remainingFuel);
  setStatus(`Recommended station: ${winner.name}.`);

  try {
    const routeLatLngs = await fetchRouteGeometry(userLocation, winner);
    drawRouteLine(routeLatLngs);
  } catch {
    setStatus(
      `Recommended station: ${winner.name} (route line could not be drawn).`,
    );
  }

  findBtn.disabled = false;
}

if (typeof document !== 'undefined') {
  retryBtn.addEventListener('click', () => {
    loadLocationAndStations();
  });
  vehicleForm.addEventListener('submit', handleFormSubmit);
  loadLocationAndStations();
}
