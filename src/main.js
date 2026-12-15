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
import { blendQueueData } from './blend.js';
import {
  calculateTotalExpectedTime,
  rankStations,
  explainRecommendation,
} from './ranking.js';
import { isConfigured } from './config.js';
import {
  signInWithMagicLink,
  signOut,
  getCurrentUser,
  submitQueueReport,
  fetchRecentReports,
} from './reports.js';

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
const recDataBadge = document.getElementById('rec-data-badge');
const recName = document.getElementById('rec-name');
const recExplanation = document.getElementById('rec-explanation');
const recDistance = document.getElementById('rec-distance');
const recTravel = document.getElementById('rec-travel');
const recFuel = document.getElementById('rec-fuel');
const recQueue = document.getElementById('rec-queue');
const recWait = document.getElementById('rec-wait');
const recConfidence = document.getElementById('rec-confidence');

const resultsSection = document.getElementById('results-section');
const reportsNotice = document.getElementById('reports-notice');
const resultsTbody = document.getElementById('results-tbody');

const reportPanel = document.getElementById('report-panel');
const authSignedOut = document.getElementById('auth-signed-out');
const authSignedIn = document.getElementById('auth-signed-in');
const reportEmailInput = document.getElementById('report-email');
const magicLinkBtn = document.getElementById('magic-link-btn');
const signedInEmail = document.getElementById('signed-in-email');
const signOutBtn = document.getElementById('sign-out-btn');
const reportForm = document.getElementById('report-form');
const reportStationSelect = document.getElementById('report-station');
const reportWaitingInput = document.getElementById('report-waiting');
const reportBaysInput = document.getElementById('report-bays');
const reportFeedback = document.getElementById('report-feedback');
const reportSubmitBtn = document.getElementById('report-submit-btn');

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

function getBadgeClass(label) {
  if (label === 'Recently reported') {
    return 'badge-reported';
  }
  if (label === 'Mixed') {
    return 'badge-mixed';
  }
  return 'badge-simulated';
}

function renderRecommendation(winner, explanation, remainingFuel) {
  recDataBadge.textContent = winner.queueLabel;
  recDataBadge.className = getBadgeClass(winner.queueLabel);
  recName.textContent = winner.name;
  recExplanation.textContent = explanation;
  recDistance.textContent = `${formatNumber(winner.roadDistanceKm, 2)} km`;
  recTravel.textContent = `${formatNumber(winner.travelTimeMinutes, 1)} min`;
  recFuel.textContent = `${formatNumber(winner.fuelRequired, 2)} L / ${formatNumber(remainingFuel, 2)} L`;
  recQueue.textContent = `${formatNumber(winner.blendedQueue.vehiclesWaiting, 1)} waiting, ${winner.blendedQueue.activeBays} bays`;
  recWait.textContent = `${formatNumber(winner.waitTimeMinutes, 1)} min`;
  recConfidence.textContent = winner.queueConfidence;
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
        <td>${formatNumber(station.blendedQueue.vehiclesWaiting, 1)}</td>
        <td>${station.blendedQueue.activeBays}</td>
        <td>${waitText}</td>
        <td>${totalText}</td>
        <td><span class="${getBadgeClass(station.queueLabel)}">${escapeHtml(station.queueLabel)}</span></td>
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
  populateReportStations(stations);
  setStatus(
    `Found ${stations.length} nearby fuel station${stations.length === 1 ? '' : 's'}. Enter your vehicle details to find the best station.`,
  );
}

function setReportFeedback(message, isError = false) {
  if (!reportFeedback) {
    return;
  }
  reportFeedback.textContent = message;
  reportFeedback.classList.toggle('is-error', isError);
  reportFeedback.hidden = !message;
}

function populateReportStations(stationList) {
  if (!reportStationSelect) {
    return;
  }
  reportStationSelect.innerHTML = '';
  if (!Array.isArray(stationList) || stationList.length === 0) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = 'No stations loaded';
    reportStationSelect.appendChild(emptyOpt);
    if (reportSubmitBtn) {
      reportSubmitBtn.disabled = true;
    }
    return;
  }

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Select a station…';
  reportStationSelect.appendChild(placeholder);

  for (const station of stationList) {
    const option = document.createElement('option');
    option.value = station.id;
    option.textContent = station.name;
    reportStationSelect.appendChild(option);
  }

  if (reportSubmitBtn) {
    reportSubmitBtn.disabled = false;
  }
}

async function refreshAuthUi() {
  if (!reportPanel || !isConfigured()) {
    return;
  }
  const auth = await getCurrentUser();
  if (auth.unavailable) {
    authSignedOut.hidden = false;
    authSignedIn.hidden = true;
    setReportFeedback('Queue report service is unavailable.', true);
    return;
  }
  if (auth.user) {
    authSignedOut.hidden = true;
    authSignedIn.hidden = false;
    signedInEmail.textContent = auth.user.email ?? 'Signed-in user';
  } else {
    authSignedOut.hidden = false;
    authSignedIn.hidden = true;
    signedInEmail.textContent = '';
  }
}

async function handleMagicLinkClick() {
  setReportFeedback('');
  magicLinkBtn.disabled = true;
  const result = await signInWithMagicLink(reportEmailInput.value);
  setReportFeedback(result.message, !result.ok);
  magicLinkBtn.disabled = false;
}

async function handleSignOutClick() {
  setReportFeedback('');
  signOutBtn.disabled = true;
  const result = await signOut();
  setReportFeedback(result.message, !result.ok);
  await refreshAuthUi();
  signOutBtn.disabled = false;
}

async function handleReportSubmit(event) {
  event.preventDefault();
  setReportFeedback('');

  const stationId = reportStationSelect.value;
  const vehiclesWaiting =
    reportWaitingInput.value.trim() === ''
      ? Number.NaN
      : Number(reportWaitingInput.value);
  const activeBays =
    reportBaysInput.value.trim() === ''
      ? Number.NaN
      : Number(reportBaysInput.value);

  reportSubmitBtn.disabled = true;
  const result = await submitQueueReport({
    stationId,
    vehiclesWaiting,
    activeBays,
  });
  setReportFeedback(result.message, !result.ok);
  if (result.ok) {
    reportWaitingInput.value = '';
    reportBaysInput.value = '';
  }
  reportSubmitBtn.disabled = false;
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
  const reportsResult = await fetchRecentReports(
    routedStations.map((s) => s.id),
    now,
  );

  const reportsByStation = new Map();
  for (const report of reportsResult.reports ?? []) {
    if (!reportsByStation.has(report.stationId)) {
      reportsByStation.set(report.stationId, []);
    }
    reportsByStation.get(report.stationId).push(report);
  }

  if (reportsNotice) {
    if (reportsResult.unavailable) {
      reportsNotice.textContent =
        'Crowdsourced queue reports are unavailable; showing simulated queue data.';
      reportsNotice.hidden = false;
    } else {
      reportsNotice.textContent = '';
      reportsNotice.hidden = true;
    }
  }

  const evaluatedStations = routedStations.map((station) => {
    const simulated = simulateQueue(station.id, now);
    const stationReports = reportsByStation.get(station.id) ?? [];
    const blendedQueue = blendQueueData(simulated, stationReports);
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
      blendedQueue.vehiclesWaiting,
      blendedQueue.activeBays,
      blendedQueue.averageServiceTime,
    );
    const totalTimeMinutes =
      station.routeAvailable && feasible
        ? calculateTotalExpectedTime(station.travelTimeMinutes, waitTimeMinutes)
        : null;

    return {
      ...station,
      queue: simulated,
      blendedQueue,
      queueLabel: blendedQueue.label,
      queueConfidence: blendedQueue.confidence,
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
  if (reportPanel && isConfigured()) {
    reportPanel.hidden = false;
    magicLinkBtn.addEventListener('click', handleMagicLinkClick);
    signOutBtn.addEventListener('click', handleSignOutClick);
    reportForm.addEventListener('submit', handleReportSubmit);
    refreshAuthUi();
  }
  loadLocationAndStations();
}
