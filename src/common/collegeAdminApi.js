import { erpHost, generateApiUrl } from "./apiHost.js";
import apiHeaders from "./apiHeader";

/**
 * Fetch holidays within a date range
 * @param {Object} range - {startDate: "YYYY-MM-DD", endDate: "YYYY-MM-DD"}
 * @param {AbortSignal} signal - Optional abort signal
 * @returns {Promise<Array>} Array of holiday objects
 */
export async function fetchHolidays(range, signal) {
  const params = new URLSearchParams();
  if (range.startDate) params.set("startDate", range.startDate);
  if (range.endDate) params.set("endDate", range.endDate);
  
  const url = generateApiUrl(erpHost, `organization/holidays?${params.toString()}`);
  
  const response = await fetch(url, {
    method: "GET",
    headers: apiHeaders(),
    signal,
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch holidays (${response.status})`);
  }
  
  const data = await response.json();
  return data.data || data || [];
}

/**
 * Save or update a holiday
 * @param {Object} holiday - {date: "YYYY-MM-DD", name: string, companyId?: number}
 * @returns {Promise<Object>} Saved holiday object
 */
export async function saveHoliday(holiday) {
  const url = generateApiUrl(erpHost, "organization/holidays");
  
  const payload = {
    date: holiday.date,
    name: holiday.name,
    companyId: holiday.companyId || null,
  };
  
  const response = await fetch(url, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to save holiday (${response.status})`);
  }
  
  const data = await response.json();
  return data.data || data;
}

/**
 * Edit an existing holiday
 * @param {Object} payload - Complete payload with original and updated fields
 * @returns {Promise<Object>} Updated holiday object
 */
export async function editHoliday(payload) {
  const url = generateApiUrl(erpHost, "organization/holidays");
  
  console.log("Edit Holiday Payload:", JSON.stringify(payload, null, 2));
  
  const response = await fetch(url, {
    method: "PUT",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to edit holiday (${response.status})`);
  }
  
  const data = await response.json();
  return data.data || data;
}

/**
 * Delete a holiday
 * @param {Object} holiday - {name, startDate, endDate, companyId}
 * @returns {Promise<void>}
 */
export async function deleteHoliday(holiday) {
  const url = generateApiUrl(erpHost, "organization/holidays");
  
  const payload = {
    date: holiday.startDate,
    name: holiday.name,
    companyId: holiday.companyId
  };
  
  const response = await fetch(url, {
    method: "DELETE",
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to delete holiday (${response.status})`);
  }
  
  return await response.json();
}

/**
 * Fetch attendance summaries for all students across companies
 * @param {Object} params - {search?: string, startDate?: string, endDate?: string, page?: number, size?: number}
 * @param {AbortSignal} signal - Optional abort signal
 * @returns {Promise<Object>} {students: Array, pagination: Object}
 */
export async function fetchAttendanceSummaries(params, signal) {
  const queryParams = new URLSearchParams();
  if (params.search) queryParams.set("search", params.search);
  if (params.startDate) queryParams.set("startDate", params.startDate);
  if (params.endDate) queryParams.set("endDate", params.endDate);
  if (params.page != null) queryParams.set("page", params.page);
  if (params.size != null) queryParams.set("size", params.size);
  
  const url = generateApiUrl(erpHost, `organization/attendance/history?${queryParams.toString()}`);
  
  const response = await fetch(url, {
    method: "GET",
    headers: apiHeaders(),
    signal,
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch attendance summaries (${response.status})`);
  }
  
  const data = await response.json();
  return data.data || data || { students: [], pagination: {} };
}

/**
 * Fetch detailed attendance history for a specific student
 * @param {number} studentId - Student ID
 * @param {Object} params - {startDate?: string, endDate?: string}
 * @param {AbortSignal} signal - Optional abort signal
 * @returns {Promise<Object>} {summary: Object, records: Array}
 */
export async function fetchStudentHistory(studentId, params, signal) {
  const queryParams = new URLSearchParams();
  if (params.startDate) queryParams.set("startDate", params.startDate);
  if (params.endDate) queryParams.set("endDate", params.endDate);
  
  const url = generateApiUrl(erpHost, `organization/students/${studentId}/attendance/history?${queryParams.toString()}`);
  
  const response = await fetch(url, {
    method: "GET",
    headers: apiHeaders(),
    signal,
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Failed to fetch student history (${response.status})`);
  }
  
  const data = await response.json();
  return data.data || data || { summary: {}, records: [] };
}
