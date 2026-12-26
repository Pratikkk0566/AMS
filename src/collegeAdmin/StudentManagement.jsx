import { useEffect, useState, useCallback } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import GuidedFaceEnrollmentModal from "./GuidedFaceEnrollmentModal";
import { exportTableToCsv, formatDateForFilename, sanitizeFilenamePart } from "../utils/exportUtils";

const EMPTY_STUDENT_FORM = {
  companyId: "",
  fullName: "",
  enrollmentNumber: "",
  username: "",
  email: "",
  mobileNumber: "",
  course: "Computer Science",
  gender: "Male",
  internshipStartDate: new Date().toISOString().slice(0, 10),
  internshipEndDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
};

const inputClass =
    "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15";

const STATUS_STYLE = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  INACTIVE: "bg-amber-50 text-amber-700 ring-amber-200",
  ARCHIVED: "bg-rose-50 text-rose-700 ring-rose-200",
};

export default function StudentManagement({ companies = [], readOnly = false }) {
  const [selectedCompanyId, setSelectedCompanyId] = useState("ALL"); // Default to "ALL"
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Pagination state
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [showActionsPopup, setShowActionsPopup] = useState(false);
  const [showSwitchCompanyModal, setShowSwitchCompanyModal] = useState(false);
  const [switchCompanyTargetId, setSwitchCompanyTargetId] = useState("");
  const [actionsStudent, setActionsStudent] = useState(null);
  const [enrollingStudent, setEnrollingStudent] = useState(null);
  const [enrollingStudentId, setEnrollingStudentId] = useState(null);
  const [forceReenroll, setForceReenroll] = useState(false);

  const [activeStudent, setActiveStudent] = useState(null);
  const [form, setForm] = useState(EMPTY_STUDENT_FORM);
  const [auditReason, setAuditReason] = useState("");
  const [nextStatus, setNextStatus] = useState("INACTIVE");
  const [submitting, setSubmitting] = useState(false);
  const [enrollingFaceAfterSave, setEnrollingFaceAfterSave] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [credentialNotice, setCredentialNotice] = useState(null);

  // Determine if viewing all companies or specific company
  const isViewingAllCompanies = selectedCompanyId === "ALL";
  const effectiveCompanyId = isViewingAllCompanies ? null : (selectedCompanyId || (companies[0]?.id ? String(companies[0].id) : ""));

  // Main fetch function with pagination and filtering
  const fetchStudents = useCallback(
      async (companyId, targetPage = 0, size = pageSize, query = search, status = statusFilter) => {
        setLoading(true);
        setError("");
        try {
          const queryParams = new URLSearchParams({
            page: String(targetPage),
            size: String(size),
            sortBy: "created_at",
            sortDir: "desc",
          });
          if (status && status !== "ALL") {
            queryParams.append("status", status);
          }
          if (query && query.trim()) {
            queryParams.append("search", query.trim());
          }

          let url;
          // Use organization-level API when "ALL" is selected
          if (companyId === "ALL" || companyId === null) {
            url = `${ADMIN_ENDPOINTS.ORG_STUDENTS_LIST}?${queryParams.toString()}`;
          } else {
            url = `${ADMIN_ENDPOINTS.STUDENTS_LIST(companyId)}?${queryParams.toString()}`;
          }

          const res = await fetch(url, { headers: apiHeaders() });

          if (res.status === 422) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(
                errData.error === "ROSTER_EXCEEDS_UNPAGINATED_LIMIT"
                    ? `Roster limit exceeded (${errData.totalElements} records). Unpaginated export is capped at ${errData.maxUnpaginatedLimit}.`
                    : "Unprocessable student request."
            );
          }

          const resData = await res.json().catch(() => ({}));
          if (!res.ok || !resData.success) {
            throw new Error(resData.message || `Failed to load students (${res.status})`);
          }

          // Handle different response structures
          let studentsData = [];
          let paginationData = null;
          
          // Organization API returns { data: { students: [], pagination: {} } }
          if (resData.data && resData.data.students) {
            studentsData = resData.data.students;
            paginationData = resData.data.pagination;
          }
          // Company API returns { data: [], pagination: {} }
          else if (Array.isArray(resData.data)) {
            studentsData = resData.data;
            paginationData = resData.pagination;
          }

          if (paginationData) {
            setStudents(studentsData || []);
            setPage(paginationData.page);
            setTotalPages(paginationData.totalPages);
            setTotalElements(paginationData.totalElements);
          } else {
            setStudents(studentsData);
            setTotalPages(1);
            setTotalElements(studentsData.length);
            setPage(0);
          }

          // Fetch biometric face status for all students
          if (studentsData && studentsData.length > 0) {
            fetchBiometricStatusForStudents(studentsData, companyId);
          }
        } catch (err) {
          setError(err.message || "Failed to load students.");
          setStudents([]);
        } finally {
          setLoading(false);
        }
      },
      [pageSize, search, statusFilter]
  );

  // Fetch face status for all students in the list
  const fetchBiometricStatusForStudents = async (studentsList, companyId) => {
    try {
      // Fetch face status for each student
      const statusPromises = studentsList.map(async (student) => {
        try {
          // Skip if viewing all companies and no companyId on student
          const studentCompanyId = student.companyId || companyId;
          if (!studentCompanyId || studentCompanyId === "ALL") {
            return { studentId: student.id, faceEnrolled: null };
          }

          const statusUrl = ADMIN_ENDPOINTS.STUDENT_FACE_STATUS(studentCompanyId, student.id);
          const statusRes = await fetch(statusUrl, { headers: apiHeaders() });
          
          if (statusRes.ok) {
            const statusData = await statusRes.json().catch(() => ({}));
            // Response format: { "studentId": 2, "username": "viraj010", "faceEnrolled": true, "success": true }
            return {
              studentId: student.id,
              faceEnrolled: statusData.faceEnrolled ?? null,
              username: statusData.username || student.username,
            };
          }
          return { studentId: student.id, faceEnrolled: null };
        } catch {
          return { studentId: student.id, faceEnrolled: null };
        }
      });

      const statuses = await Promise.all(statusPromises);

      // Update students with face enrollment status
      setStudents((prevStudents) =>
        prevStudents.map((student) => {
          const status = statuses.find((s) => s.studentId === student.id);
          if (status) {
            return { 
              ...student, 
              faceEnrolled: status.faceEnrolled,
              // Ensure username is consistent
              username: status.username || student.username 
            };
          }
          return student;
        })
      );
    } catch (err) {
      console.error("Failed to fetch biometric statuses:", err);
      // Don't show error to user, biometric status is supplementary
    }
  };

  // Fetch when company, page, or filters change
  useEffect(() => {
    if (selectedCompanyId === "ALL") {
      fetchStudents("ALL", page, pageSize, search, statusFilter);
    } else if (effectiveCompanyId) {
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    }
  }, [selectedCompanyId, page, pageSize, statusFilter, fetchStudents]);

  // Handle live search with reset to page 0
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    if (selectedCompanyId === "ALL") {
      fetchStudents("ALL", 0, pageSize, search, statusFilter);
    } else {
      fetchStudents(effectiveCompanyId, 0, pageSize, search, statusFilter);
    }
  };

  const setFormField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const openAddModal = () => {
    setError("");
    setSuccess("");
    setCredentialNotice(null);
    setEnrollingFaceAfterSave(false);
    setForm({
      ...EMPTY_STUDENT_FORM,
      companyId: isViewingAllCompanies ? "" : effectiveCompanyId,
    });
    setShowAddModal(true);
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setEnrollingFaceAfterSave(false);
    setError("");
  };

  const validateStudentForm = (f, isEdit = false) => {
    if (!isEdit && !f.companyId) return "Please select an assigned company.";
    if (!f.fullName || !f.fullName.trim()) return "Full name is required.";
    if (!isEdit && (!f.enrollmentNumber || !f.enrollmentNumber.trim())) return "Enrollment number is required.";
    if (!isEdit && (!f.username || !f.username.trim() || f.username.trim().length < 4)) return "Username must be at least 4 characters.";
    if (!f.email || !f.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Enter a valid email address.";
    if (!f.mobileNumber || !f.mobileNumber.trim()) return "Mobile number is required.";
    if (!f.course || !f.course.trim()) return "Course is required.";
    if (!f.internshipStartDate) return "Start date is required.";
    if (!f.internshipEndDate) return "End date is required.";
    if (new Date(f.internshipStartDate) > new Date(f.internshipEndDate)) {
      return "End date must be after start date.";
    }
    return "";
  };

  const handleAddSubmit = async (e, enrollFace = false) => {
    if (readOnly) return;
    if (e && e.preventDefault) e.preventDefault();
    setError("");
    setSuccess("");
    setCredentialNotice(null);

    const valErr = validateStudentForm(form);
    if (valErr) {
      setError(valErr);
      return;
    }

    setSubmitting(true);
    setEnrollingFaceAfterSave(Boolean(enrollFace));
    try {
      const payload = {
        fullName: form.fullName.trim(),
        enrollmentNumber: form.enrollmentNumber.trim(),
        email: form.email.trim(),
        mobileNumber: form.mobileNumber.trim(),
        course: form.course.trim(),
        gender: form.gender,
        username: form.username.trim(),
        internshipStartDate: form.internshipStartDate,
        internshipEndDate: form.internshipEndDate,
      };

      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_CREATE(form.companyId), {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(payload),
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || `Failed to create student (${res.status})`);
      }

      const createdStudent = resData.data;
      const targetCompanyId = form.companyId;

      setSuccess(`Student ${payload.fullName} enrolled successfully.`);
      if (createdStudent?.temporaryPassword) {
        setCredentialNotice({
          username: createdStudent.username,
          temporaryPassword: createdStudent.temporaryPassword,
        });
      }
      setShowAddModal(false);
      fetchStudents(targetCompanyId, page, pageSize, search, statusFilter);

      if (enrollFace && createdStudent) {
        handleOpenEnrollModal({
          ...createdStudent,
          companyId: targetCompanyId,
        });
      }
    } catch (err) {
      setError(err.message || "Could not enroll student.");
    } finally {
      setSubmitting(false);
      setEnrollingFaceAfterSave(false);
    }
  };

  const openEditModal = (student) => {
    setActiveStudent(student);
    setForm({
      fullName: student.fullName || "",
      enrollmentNumber: student.enrollmentNumber || "",
      email: student.email || "",
      mobileNumber: student.mobileNumber || "",
      course: student.course || "",
      gender: student.gender || "Male",
      internshipStartDate: student.internshipStartDate || "",
      internshipEndDate: student.internshipEndDate || "",
      companyId: student.companyId || effectiveCompanyId,
    });
    setError("");
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e) => {
    if (readOnly) return;
    if (e && e.preventDefault) e.preventDefault();
    if (!activeStudent) return;
    setError("");

    const valErr = validateStudentForm(form, true);
    if (valErr) {
      setError(valErr);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        mobileNumber: form.mobileNumber.trim(),
        course: form.course.trim(),
        gender: form.gender,
        internshipStartDate: form.internshipStartDate,
        internshipEndDate: form.internshipEndDate,
      };

      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_UPDATE(effectiveCompanyId, activeStudent.id), {
        method: "PUT",
        headers: apiHeaders(),
        body: JSON.stringify(payload),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to update student profile.");
      }
      setSuccess("Student profile updated successfully.");
      setShowEditModal(false);
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    } catch (err) {
      setError(err.message || "Could not update student.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReissueCredentials = async (student) => {
    if (readOnly) return;
    if (!student) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_REISSUE_CREDENTIALS(effectiveCompanyId, student.id), {
        method: "POST",
        headers: apiHeaders(),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to reissue temporary credentials.");
      }
      setSuccess(`Temporary credentials reissued successfully for ${student.fullName}.`);
      if (resData.data?.temporaryPassword) {
        setCredentialNotice({
          username: resData.data.username || student.username,
          temporaryPassword: resData.data.temporaryPassword,
        });
      }
      setShowDetailModal(false);
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    } catch (err) {
      setError(err.message || "Could not reissue credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const openStatusModal = (student) => {
    setActiveStudent(student);
    setNextStatus(student.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");
    setError("");
    setShowStatusModal(true);
  };

  const handleStatusSubmit = async () => {
    if (readOnly) return;
    if (!activeStudent) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_STATUS(effectiveCompanyId, activeStudent.id), {
        method: "PATCH",
        headers: apiHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to change student status.");
      }
      setSuccess(`Student status updated to ${nextStatus}.`);
      setShowStatusModal(false);
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    } catch (err) {
      setError(err.message || "Could not update student status.");
    } finally {
      setSubmitting(false);
    }
  };

  const openArchiveModal = (student) => {
    setActiveStudent(student);
    setError("");
    setShowArchiveModal(true);
  };

  const handleArchiveSubmit = async () => {
    if (readOnly) return;
    if (!activeStudent) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_ARCHIVE(effectiveCompanyId, activeStudent.id), {
        method: "PATCH",
        headers: apiHeaders(),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to archive student.");
      }
      setSuccess(`Student ${activeStudent.fullName} archived successfully. Historical attendance is preserved.`);
      setShowArchiveModal(false);
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    } catch (err) {
      setError(err.message || "Could not archive student.");
    } finally {
      setSubmitting(false);
    }
  };

  const openSwitchCompanyModal = (student) => {
    setActiveStudent(student);
    setSwitchCompanyTargetId(student.companyId || "");
    setError("");
    setShowSwitchCompanyModal(true);
  };

  const handleSwitchCompanySubmit = async () => {
    if (readOnly) return;
    if (!activeStudent || !switchCompanyTargetId) {
      setError("Please select a target company.");
      return;
    }
    if (String(activeStudent.companyId) === String(switchCompanyTargetId)) {
      setError("Student is already in this company.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const payload = {
        fromCompanyId: parseInt(activeStudent.companyId, 10),
        targetCompanyId: parseInt(switchCompanyTargetId, 10)
      };

      const res = await fetch(ADMIN_ENDPOINTS.ORG_STUDENT_SWITCH_COMPANY(activeStudent.id), {
        method: "PATCH",
        headers: apiHeaders(),
        body: JSON.stringify(payload),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to switch company.");
      }
      
      const targetCompanyName = companies.find(c => String(c.id) === String(switchCompanyTargetId))?.name || "new company";
      setSuccess(`${activeStudent.fullName} has been successfully moved to ${targetCompanyName}.`);
      setShowSwitchCompanyModal(false);
      setSwitchCompanyTargetId("");
      
      // Refresh the list
      if (selectedCompanyId === "ALL") {
        fetchStudents("ALL", page, pageSize, search, statusFilter);
      } else {
        fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
      }
    } catch (err) {
      setError(err.message || "Could not switch company.");
    } finally {
      setSubmitting(false);
    }
  };

  const openRestoreModal = (student) => {
    setActiveStudent(student);
    setAuditReason("");
    setError("");
    setShowRestoreModal(true);
  };

  const handleRestoreSubmit = async (e) => {
    if (readOnly) return;
    e.preventDefault();
    if (!activeStudent) return;
    if (!auditReason.trim()) {
      setError("A non-blank institutional justification reason is mandatory for student restoration.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(ADMIN_ENDPOINTS.STUDENT_RESTORE(effectiveCompanyId, activeStudent.id), {
        method: "PATCH",
        headers: apiHeaders(),
        body: JSON.stringify({ reason: auditReason.trim() }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.message || "Failed to restore student.");
      }
      setSuccess(`Student ${activeStudent.fullName} restored successfully.`);
      if (resData.data?.temporaryPassword) {
        setCredentialNotice({
          username: resData.data.username,
          temporaryPassword: resData.data.temporaryPassword,
        });
      }
      setShowRestoreModal(false);
      fetchStudents(effectiveCompanyId, page, pageSize, search, statusFilter);
    } catch (err) {
      setError(err.message || "Could not restore student.");
    } finally {
      setSubmitting(false);
    }
  };

  const openDetailModal = (student) => {
    setActiveStudent(student);
    setShowDetailModal(true);
  };

  // Biometric registration and replacement are College Admin-only actions.
  // The burst modal uses POST for first enrollment and PUT for re-enrollment.
  const handleOpenEnrollModal = (student, updateExisting = false) => {
    if (readOnly || !student || student.status === "ARCHIVED") return;
    setEnrollingStudent(student);
    setEnrollingStudentId(student.id);
    setForceReenroll(Boolean(updateExisting));
    setShowEnrollModal(true);
  };

  const handleCloseEnrollModal = () => {
    setShowEnrollModal(false);
    setEnrollingStudent(null);
    setEnrollingStudentId(null);
    setForceReenroll(false);
  };

  const handleEnrollSuccess = () => {
    const targetCompanyId = enrollingStudent?.companyId || effectiveCompanyId;
    const studentName = enrollingStudent?.fullName || "student";
    setSuccess(
        forceReenroll
            ? `Face biometric updated successfully for ${studentName}.`
            : `Face biometric enrolled successfully for ${studentName}.`
    );
    setShowEnrollModal(false);
    setEnrollingStudent(null);
    setEnrollingStudentId(null);
    setForceReenroll(false);
    fetchStudents(targetCompanyId, page, pageSize, search, statusFilter);
  };

  // One Options popup contains every student-row action.
  // In read-only Super Admin support mode, only View Details is available.
  const openActionsPopup = (student) => {
    setActionsStudent(student);
    setShowActionsPopup(true);
  };

  const closeActionsPopup = () => {
    setShowActionsPopup(false);
    setActionsStudent(null);
  };

  const runStudentAction = (action) => {
    const student = actionsStudent;
    closeActionsPopup();
    if (!student) return;

    switch (action) {
      case "view":
        openDetailModal(student);
        break;
      case "edit":
        if (!readOnly && student.status !== "ARCHIVED") openEditModal(student);
        break;
      case "switchCompany":
        if (!readOnly && student.status !== "ARCHIVED") openSwitchCompanyModal(student);
        break;
      case "biometric":
        if (!readOnly && student.status !== "ARCHIVED" &&
            (student.faceEnrolled === true || student.faceEnrolled === false)) {
          handleOpenEnrollModal(student, student.faceEnrolled === true);
        }
        break;
      case "status":
        if (!readOnly && student.status !== "ARCHIVED") openStatusModal(student);
        break;
      case "archive":
        if (!readOnly && student.status !== "ARCHIVED") openArchiveModal(student);
        break;
      case "restore":
        if (!readOnly && student.status === "ARCHIVED") openRestoreModal(student);
        break;
      default:
        break;
    }
  };

  const selectedCompanyName = isViewingAllCompanies
      ? "All Companies"
      : companies.find((c) => String(c.id) === String(effectiveCompanyId))?.name ||
        companies.find((c) => String(c.id) === String(effectiveCompanyId))?.companyName ||
        "Selected Company";

  const [isExporting, setIsExporting] = useState(false);

  const handleExportStudents = async () => {
    if (!effectiveCompanyId) {
      setError("Please select a company to export students.");
      return;
    }

    setIsExporting(true);
    setError("");
    try {
      let exportData = [];

      // If current loaded students represent the full filtered set, use them
      if (totalElements <= students.length && totalElements > 0) {
        exportData = students;
      } else {
        // Fetch all matching records from backend
        const queryParams = new URLSearchParams();
        if (statusFilter && statusFilter !== "ALL") {
          queryParams.append("status", statusFilter);
        }
        if (search && search.trim()) {
          queryParams.append("search", search.trim());
        }

        // Determine which API to call
        let apiUrl;
        if (isViewingAllCompanies) {
          apiUrl = ADMIN_ENDPOINTS.ORG_STUDENTS_LIST;
        } else {
          apiUrl = ADMIN_ENDPOINTS.STUDENTS_LIST(effectiveCompanyId);
        }

        // Try unpaginated fetch first
        const unpaginatedUrl = `${apiUrl}?${queryParams.toString()}`;
        const res = await fetch(unpaginatedUrl, { headers: apiHeaders() });

        if (res.ok) {
          const resJson = await res.json().catch(() => ({}));
          // Handle different response structures
          if (resJson.data && resJson.data.students) {
            exportData = resJson.data.students; // Organization API
          } else if (Array.isArray(resJson.data)) {
            exportData = resJson.data; // Company API
          }
        }

        // Fallback: if paginated or 422 returned, page through
        if (exportData.length === 0) {
          let currentPage = 0;
          let hasMore = true;
          const pageSizeForExport = 100;

          while (hasMore) {
            const pageParams = new URLSearchParams(queryParams);
            pageParams.set("page", String(currentPage));
            pageParams.set("size", String(pageSizeForExport));

            const pageUrl = `${apiUrl}?${pageParams.toString()}`;
            const pageRes = await fetch(pageUrl, { headers: apiHeaders() });
            if (!pageRes.ok) break;

            const pageJson = await pageRes.json().catch(() => ({}));
            let chunk = [];
            if (pageJson.data && pageJson.data.students) {
              chunk = pageJson.data.students; // Organization API
            } else if (Array.isArray(pageJson.data)) {
              chunk = pageJson.data; // Company API
            }
            
            exportData.push(...chunk);

            if (pageJson.pagination || (pageJson.data && pageJson.data.pagination)) {
              const pag = pageJson.pagination || pageJson.data.pagination;
              hasMore = !pag.last && currentPage + 1 < pag.totalPages;
            } else {
              hasMore = chunk.length === pageSizeForExport;
            }
            currentPage++;
            if (currentPage > 50) break; // Safety cap
          }
        }
      }

      if (exportData.length === 0) {
        setError("No student records found to export.");
        return;
      }

      const columns = [
        { label: "Student Name", format: (v, r) => r.fullName || r.studentName || "" },
        { label: "Username", key: "username" },
        { label: "Enrollment Number", format: (v, r) => r.enrollmentNumber || r.studentCode || "" },
        { label: "Course", key: "course" },
        { label: "Gender", key: "gender" },
        { label: "Email", key: "email" },
        { label: "Mobile Number", key: "mobileNumber" },
        { label: "Assigned Company", format: (v, r) => isViewingAllCompanies ? (r.companyName || "—") : selectedCompanyName },
        { label: "Company Status", format: (v, r) => isViewingAllCompanies ? (r.companyStatus || "—") : "—" },
        { label: "Status", format: (v, r) => r.status || "ACTIVE" },
        { label: "Biometric Status", format: (v, r) => r.faceEnrolled ? "Enrolled" : "Pending" },
        { label: "Internship Start Date", key: "internshipStartDate" },
        { label: "Internship End Date", key: "internshipEndDate" },
        { label: "Registration Date", key: "createdAt" },
      ];

      const safeCompany = sanitizeFilenamePart(selectedCompanyName);
      const filename = `AMS_Students_${safeCompany}_${formatDateForFilename()}.csv`;

      exportTableToCsv({ filename, columns, data: exportData });
      setSuccess(`Exported ${exportData.length} students to ${filename}`);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to export student roster.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
      <div className="space-y-3.5">
        {/* Top Header & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Academics & Internships</p>
            <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900">Student Management</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {companies.length > 0 && (
                <select
                    value={selectedCompanyId}
                    onChange={(e) => {
                      setSelectedCompanyId(e.target.value);
                      setPage(0);
                    }}
                    className={`${inputClass} h-9 w-56 py-1.5 text-xs font-medium`}
                >
                  <option value="ALL">All Companies ({companies.length} total)</option>
                  {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || c.companyName} ({c.code || c.companyCode || "ID: " + c.id})
                      </option>
                  ))}
                </select>
            )}
            {!readOnly && (
                <button
                    type="button"
                    onClick={openAddModal}
                    className="h-9 whitespace-nowrap rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-3.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:brightness-105"
                >
                  + Add Student
                </button>
            )}
          </div>
        </div>

        {/* Notifications */}
        {success && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
              <span>{success}</span>
              <button onClick={() => setSuccess("")} className="ml-2 font-bold text-emerald-600 hover:text-emerald-900">✕</button>
            </div>
        )}

        {error && !showAddModal && !showEditModal && !showRestoreModal && !showArchiveModal && !showStatusModal && !showSwitchCompanyModal && (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
              <span>{error}</span>
              <button onClick={() => setError("")} className="ml-2 font-bold text-red-600 hover:text-red-900">✕</button>
            </div>
        )}

        {credentialNotice && (
            <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-blue-950">Student Account Temporary Credentials</p>
                <button onClick={() => setCredentialNotice(null)} className="font-bold text-blue-600 hover:text-blue-900">✕</button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <p>Username: <code className="rounded border border-blue-200 bg-white px-1.5 py-0.5 font-mono font-bold">{credentialNotice.username}</code></p>
                <p>Temp Password: <code className="rounded border border-blue-200 bg-white px-1.5 py-0.5 font-mono font-bold">{credentialNotice.temporaryPassword}</code></p>
              </div>
              <p className="text-[11px] text-blue-700">Provide these credentials to the student. They must change their password on first sign-in.</p>
            </div>
        )}

        {/* Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 flex-wrap items-center gap-2">
            <input
                className={`${inputClass} h-9 max-w-xs py-1.5 text-xs`}
                placeholder="Search name, roll no, email, username..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            <button
                type="submit"
                className="h-9 rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Search
            </button>
            <select
                className={`${inputClass} h-9 w-32 py-1.5 text-xs`}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
            <button
                type="button"
                onClick={handleExportStudents}
                disabled={isExporting || totalElements === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                title="Export filtered student roster as CSV (Excel compatible)"
            >
              <svg className="h-3.5 w-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              {isExporting ? "Exporting..." : "Export CSV"}
            </button>
          </form>
          <div className="text-[11px] font-medium text-slate-500">
            Total: <span className="font-semibold text-slate-700">{totalElements}</span> in {selectedCompanyName}
          </div>
        </div>

        {/* Students Table */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Student</th>
                <th className="py-2 pr-3 font-semibold">Enrollment / Code</th>
                {isViewingAllCompanies && <th className="py-2 pr-3 font-semibold">Company</th>}
                <th className="py-2 pr-3 font-semibold">Contact</th>
                <th className="py-2 pr-3 font-semibold">Course & Gender</th>
                <th className="py-2 pr-3 font-semibold">Internship Period</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Biometrics</th>
                <th className="py-2 text-right font-semibold">Actions</th>
              </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
              {loading && (
                  <tr>
                    <td colSpan={isViewingAllCompanies ? 9 : 8} className="py-6 text-center text-xs text-slate-500">
                      Loading student records...
                    </td>
                  </tr>
              )}
              {!loading && students.length === 0 && (
                  <tr>
                    <td colSpan={isViewingAllCompanies ? 9 : 8} className="space-y-1 py-8 text-center text-slate-500">
                      <p className="text-sm font-medium text-slate-700">
                        {isViewingAllCompanies ? "No students found across all companies." : `No students found in ${selectedCompanyName}.`}
                      </p>
                      <p className="text-xs text-slate-500">
                        {isViewingAllCompanies ? "Select a specific company to add students." : 'Click "+ Add Student" to register and assign an intern.'}
                      </p>
                    </td>
                  </tr>
              )}
              {!loading &&
                  students.map((s) => (
                      <tr key={s.id} className="transition hover:bg-slate-50">
                        <td className="py-2 pr-3">
                          <p className="font-semibold leading-snug text-slate-900">{s.fullName}</p>
                          <p className="font-mono text-[11px] leading-tight text-slate-500">@{s.username}</p>
                        </td>
                        <td className="py-2 pr-3">
                          <p className="leading-snug text-slate-900">{s.enrollmentNumber}</p>
                          <p className="font-mono text-[11px] leading-tight text-slate-500">{s.studentCode}</p>
                        </td>
                        {isViewingAllCompanies && (
                          <td className="py-2 pr-3">
                            <p className="font-medium leading-snug text-slate-900">{s.companyName || "—"}</p>
                            <p className="text-[11px] leading-tight text-slate-500">
                              {s.companyStatus === "ACTIVE" ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                                  Active
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                                  {s.companyStatus || "Inactive"}
                                </span>
                              )}
                            </p>
                          </td>
                        )}
                        <td className="py-2 pr-3">
                          <p className="leading-snug text-slate-900">{s.mobileNumber}</p>
                          <p className="text-[11px] leading-tight text-slate-500">{s.email}</p>
                        </td>
                        <td className="py-2 pr-3">
                          <p className="leading-snug text-slate-900">{s.course}</p>
                          <p className="text-[11px] leading-tight text-slate-500">{s.gender}</p>
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 text-[11px] tabular-nums text-slate-600">
                          {s.internshipStartDate} → {s.internshipEndDate}
                        </td>
                        <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${STATUS_STYLE[s.status] || STATUS_STYLE.ACTIVE}`}>
                        {s.status}
                      </span>
                        </td>
                        <td className="py-2 pr-3">
                          {s.faceEnrolled === true ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          Enrolled
                        </span>
                          ) : s.faceEnrolled === false ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                          Not Enrolled
                        </span>
                          ) : (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600" title="Biometric status unavailable">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                          Unavailable
                        </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-2 text-right">
                          <button
                              type="button"
                              onClick={() => openActionsPopup(s)}
                              aria-haspopup="dialog"
                              aria-label={`Open actions for ${s.fullName}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            Options
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span>Rows:</span>
              <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-700 outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span>
              Page {page + 1} of {Math.max(1, totalPages)} ({totalElements} items)
            </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                  disabled={page <= 0 || loading}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                  disabled={page >= totalPages - 1 || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Student Actions Popup */}
        {showActionsPopup && actionsStudent && (
            <div
                className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) closeActionsPopup();
                }}
            >
              <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="student-actions-title"
                  className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              >
                <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
                  <div className="min-w-0">
                    <h3 id="student-actions-title" className="text-base font-bold text-slate-900">Student Actions</h3>
                    <p className="mt-1 truncate text-sm text-slate-600">{actionsStudent.fullName}</p>
                    <p className="text-xs text-slate-400">@{actionsStudent.username}</p>
                  </div>
                  <button
                      type="button"
                      onClick={closeActionsPopup}
                      aria-label="Close student actions"
                      className="ml-3 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-2 p-4">
                  <button
                      type="button"
                      onClick={() => runStudentAction("view")}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-slate-300 hover:bg-slate-50"
                  >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5s8.268 2.943 9.542 7c-1.274 4.057-5.065 7-9.542 7s-8.268-2.943-9.542-7z" />
                    <circle cx="12" cy="12" r="3" strokeWidth="2" />
                  </svg>
                </span>
                    <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800">View Details</span>
                  <span className="block text-xs text-slate-500">Review the student's profile</span>
                </span>
                    <span className="text-slate-400">›</span>
                  </button>

                  {!readOnly && actionsStudent.status !== "ARCHIVED" && (
                      <>
                        <button
                            type="button"
                            onClick={() => runStudentAction("edit")}
                            className="flex w-full items-center gap-3 rounded-xl border border-indigo-100 p-3 text-left transition hover:bg-indigo-50"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">✎</span>
                          <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-indigo-800">Edit Student</span>
                      <span className="block text-xs text-slate-500">Change student profile information</span>
                    </span>
                          <span className="text-slate-400">›</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => runStudentAction("switchCompany")}
                            className="flex w-full items-center gap-3 rounded-xl border border-blue-200 p-3 text-left transition hover:bg-blue-50"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                            </svg>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-blue-800">Switch Company</span>
                            <span className="block text-xs text-slate-500">Move student to a different internship company</span>
                          </span>
                          <span className="text-slate-400">›</span>
                        </button>

                        <button
                            type="button"
                            disabled={enrollingStudentId === actionsStudent.id ||
                                (actionsStudent.faceEnrolled !== true && actionsStudent.faceEnrolled !== false)}
                            onClick={() => runStudentAction("biometric")}
                            className="flex w-full items-center gap-3 rounded-xl border border-violet-200 p-3 text-left transition hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-50"
                            title={actionsStudent.faceEnrolled === true
                                ? "Replace the student's existing face biometric"
                                : actionsStudent.faceEnrolled === false
                                    ? "Register the student's face biometric"
                                    : "Biometric status is unavailable"}
                        >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 11a2 2 0 100-4 2 2 0 000 4z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 12a8 8 0 0116 0M7 17a7 7 0 0010 0M12 15v6" />
                      </svg>
                    </span>
                          <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-violet-800">
                        {enrollingStudentId === actionsStudent.id
                            ? "Opening Biometric Camera..."
                            : actionsStudent.faceEnrolled === true
                                ? "Update Biometric"
                                : actionsStudent.faceEnrolled === false
                                    ? "Enroll Biometric"
                                    : "Biometric Status Unavailable"}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {actionsStudent.faceEnrolled === true
                            ? "Capture a new face burst to replace the current enrollment"
                            : "Register the student's face using burst camera capture"}
                      </span>
                    </span>
                          <span className="text-slate-400">›</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => runStudentAction("status")}
                            className="flex w-full items-center gap-3 rounded-xl border border-amber-200 p-3 text-left transition hover:bg-amber-50"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">↻</span>
                          <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-amber-800">
                        {actionsStudent.status === "ACTIVE" ? "Deactivate Student" : "Activate Student"}
                      </span>
                      <span className="block text-xs text-slate-500">Change the student's portal access</span>
                    </span>
                          <span className="text-slate-400">›</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => runStudentAction("archive")}
                            className="flex w-full items-center gap-3 rounded-xl border border-rose-200 p-3 text-left transition hover:bg-rose-50"
                        >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7h18M5 7l1 13h12l1-13M9 7V4h6v3" />
                      </svg>
                    </span>
                          <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-rose-800">Archive Student</span>
                      <span className="block text-xs text-slate-500">Archive profile and preserve attendance history</span>
                    </span>
                          <span className="text-slate-400">›</span>
                        </button>
                      </>
                  )}

                  {!readOnly && actionsStudent.status === "ARCHIVED" && (
                      <button
                          type="button"
                          onClick={() => runStudentAction("restore")}
                          className="flex w-full items-center gap-3 rounded-xl border border-emerald-200 p-3 text-left transition hover:bg-emerald-50"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">↻</span>
                        <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-emerald-800">Restore Student</span>
                    <span className="block text-xs text-slate-500">Restore the archived student account</span>
                  </span>
                        <span className="text-slate-400">›</span>
                      </button>
                  )}

                  {readOnly && (
                      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                        This organization is open in read-only support mode. Only profile viewing is available here.
                      </p>
                  )}
                </div>

                <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <button
                      type="button"
                      onClick={closeActionsPopup}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
        )}

        {/* Add Student Modal */}
        {showAddModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
                <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Enroll New Student</h3>
                    <p className="text-xs text-slate-500">Creates student profile and generates student portal access credentials.</p>
                  </div>
                  <button onClick={closeAddModal} className="text-slate-400 hover:text-slate-600 text-lg">✕</button>
                </div>

                {error && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </div>
                )}

                <form onSubmit={handleAddSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Assign to Company *</label>
                    <select
                        className={inputClass}
                        value={form.companyId}
                        onChange={setFormField("companyId")}
                    >
                      <option value="">Select Company</option>
                      {companies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || c.companyName}
                          </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
                    <input className={inputClass} placeholder="Rahul Sharma" value={form.fullName} onChange={setFormField("fullName")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Enrollment / Roll No *</label>
                    <input className={inputClass} placeholder="ENR-2026-001" value={form.enrollmentNumber} onChange={setFormField("enrollmentNumber")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Username *</label>
                    <input className={inputClass} placeholder="stu_rahul01" value={form.username} onChange={setFormField("username")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Email Address *</label>
                    <input type="email" className={inputClass} placeholder="student@institution.edu" value={form.email} onChange={setFormField("email")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Mobile Number *</label>
                    <input className={inputClass} placeholder="+91 9876543210" value={form.mobileNumber} onChange={setFormField("mobileNumber")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Course / Department *</label>
                    <input className={inputClass} placeholder="Computer Science" value={form.course} onChange={setFormField("course")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Gender *</label>
                    <select className={inputClass} value={form.gender} onChange={setFormField("gender")}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Internship Start Date *</label>
                    <input type="date" className={inputClass} value={form.internshipStartDate} onChange={setFormField("internshipStartDate")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Internship End Date *</label>
                    <input type="date" className={inputClass} value={form.internshipEndDate} onChange={setFormField("internshipEndDate")} />
                  </div>

                  {/* Biometric Face Enrollment Banner */}
                  <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-blue-50/50 to-slate-50 p-3.5 flex items-start gap-3">
                    <div className="rounded-lg bg-indigo-600 p-2 text-white shadow-sm mt-0.5 shrink-0">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <div className="text-xs text-slate-700 flex-1">
                      <p className="font-semibold text-slate-900">Biometric Face Registration</p>
                      <p className="text-slate-500 mt-0.5">
                        Click <strong>Enroll Face Registration</strong> to register the student and immediately launch the 5-pose guided biometric face capture camera.
                      </p>
                    </div>
                  </div>

                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <button
                        type="button"
                        onClick={closeAddModal}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
                    >
                      Cancel
                    </button>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                          type="submit"
                          disabled={submitting}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        {submitting && !enrollingFaceAfterSave ? "Saving..." : "Save Student"}
                      </button>
                      <button
                          type="button"
                          onClick={(e) => handleAddSubmit(e, true)}
                          disabled={submitting}
                          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-60"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        {submitting && enrollingFaceAfterSave ? "Enrolling & Launching..." : "Enroll Face Registration"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
        )}

        {/* Edit Student Modal */}
        {showEditModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
                <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Edit Student Profile</h3>
                    <p className="text-xs text-slate-500">Updating profile for {activeStudent.fullName} ({activeStudent.studentCode})</p>
                  </div>
                  <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">✕</button>
                </div>

                {error && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </div>
                )}

                <form onSubmit={handleEditSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
                    <input className={inputClass} value={form.fullName} onChange={setFormField("fullName")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Email *</label>
                    <input type="email" className={inputClass} value={form.email} onChange={setFormField("email")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Mobile Number *</label>
                    <input className={inputClass} value={form.mobileNumber} onChange={setFormField("mobileNumber")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Course *</label>
                    <input className={inputClass} value={form.course} onChange={setFormField("course")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Gender *</label>
                    <select className={inputClass} value={form.gender} onChange={setFormField("gender")}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Start Date</label>
                    <input type="date" className={inputClass} value={form.internshipStartDate} onChange={setFormField("internshipStartDate")} />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">End Date</label>
                    <input type="date" className={inputClass} value={form.internshipEndDate} onChange={setFormField("internshipEndDate")} />
                  </div>

                  <div className="sm:col-span-2 flex justify-end gap-3 pt-3 border-t border-slate-100">
                    <button
                        type="button"
                        onClick={() => setShowEditModal(false)}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-md disabled:opacity-60"
                    >
                      {submitting ? "Updating..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
        )}

        {/* Change Status Modal */}
        {showStatusModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <h3 className="text-lg font-bold text-slate-900">
                  Confirm Status Change
                </h3>
                <p className="text-sm text-slate-600">
                  Are you sure you want to change status of{" "}
                  <span className="font-semibold text-slate-900">{activeStudent.fullName}</span> from{" "}
                  <span className="font-bold">{activeStudent.status}</span> to{" "}
                  <span className="font-bold text-indigo-600">{nextStatus}</span>?
                </p>
                {nextStatus === "INACTIVE" && (
                    <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200">
                      Deactivating student will revoke active portal sessions and invalidate active JWTs.
                    </p>
                )}

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                      {error}
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                      type="button"
                      onClick={() => setShowStatusModal(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                      type="button"
                      disabled={submitting}
                      onClick={handleStatusSubmit}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {submitting ? "Updating..." : `Confirm ${nextStatus}`}
                  </button>
                </div>
              </div>
            </div>
        )}

        {/* Archive Modal */}
        {showArchiveModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <h3 className="text-lg font-bold text-rose-600">
                  Archive Student Intern
                </h3>
                <p className="text-sm text-slate-600">
                  Are you sure you want to archive{" "}
                  <span className="font-semibold text-slate-900">{activeStudent.fullName}</span> ({activeStudent.enrollmentNumber})?
                </p>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                  <p className="font-semibold">Soft Deletion & Session Invalidation:</p>
                  <p>• The student's portal account will be deactivated and active sessions revoked.</p>
                  <p>• All past attendance records and audit history are permanently preserved.</p>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                      {error}
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                      type="button"
                      onClick={() => setShowArchiveModal(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                      type="button"
                      disabled={submitting}
                      onClick={handleArchiveSubmit}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {submitting ? "Archiving..." : "Confirm Archive"}
                  </button>
                </div>
              </div>
            </div>
        )}

        {/* Switch Company Modal */}
        {showSwitchCompanyModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-blue-700">Switch Internship Company</h3>
                    <p className="text-xs text-slate-500 mt-1">Move student to a different company</p>
                  </div>
                  <button
                      type="button"
                      onClick={() => setShowSwitchCompanyModal(false)}
                      className="text-slate-400 hover:text-slate-700 text-xl"
                  >
                    ✕
                  </button>
                </div>

                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 space-y-1">
                  <p className="text-sm font-semibold text-blue-900">{activeStudent.fullName}</p>
                  <p className="text-xs text-blue-700">
                    Current Company: <span className="font-semibold">{activeStudent.companyName || "Unknown"}</span>
                  </p>
                  <p className="text-xs text-blue-700">
                    Enrollment: {activeStudent.enrollmentNumber}
                  </p>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                  <p className="font-semibold">⚠️ Important Notes:</p>
                  <p>• Student will be immediately moved to the selected company</p>
                  <p>• All past attendance records remain unchanged</p>
                  <p>• New attendance will be tracked under the new company</p>
                  <p>• Biometric enrollment remains valid across companies</p>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); handleSwitchCompanySubmit(); }} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Select Target Company *
                    </label>
                    <select
                        required
                        className={inputClass}
                        value={switchCompanyTargetId}
                        onChange={(e) => setSwitchCompanyTargetId(e.target.value)}
                    >
                      <option value="">-- Select Company --</option>
                      {companies.filter(c => String(c.id) !== String(activeStudent.companyId)).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || c.companyName} ({c.code || c.companyCode || `ID: ${c.id}`})
                          </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-slate-500">
                      Only showing companies different from the current one
                    </p>
                  </div>

                  {error && (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                        {error}
                      </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                    <button
                        type="button"
                        onClick={() => setShowSwitchCompanyModal(false)}
                        disabled={submitting}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || !switchCompanyTargetId}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting ? (
                          <>
                            <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            Switching...
                          </>
                      ) : (
                          <>
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                            </svg>
                            Switch Company
                          </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
        )}

        {/* Restore Modal */}
        {showRestoreModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <h3 className="text-lg font-bold text-emerald-700">
                  Restore Archived Student
                </h3>
                <p className="text-sm text-slate-600">
                  Restoring <span className="font-semibold text-slate-900">{activeStudent.fullName}</span> ({activeStudent.enrollmentNumber}).
                </p>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 space-y-1">
                  <p className="font-semibold">Restoration Security Policy:</p>
                  <p>• A mandatory institutional justification reason is required for audit logging.</p>
                  <p>• A new temporary password will be generated, and the student will be forced to change it on their next login.</p>
                </div>

                <form onSubmit={handleRestoreSubmit} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Mandatory Audit / Restoration Reason *
                    </label>
                    <textarea
                        required
                        rows={3}
                        className={inputClass}
                        placeholder="e.g. Approved administrative re-admission for 2026 academic term (Ref: ADM-2026-992)"
                        value={auditReason}
                        onChange={(e) => setAuditReason(e.target.value)}
                    />
                  </div>

                  {error && (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                        {error}
                      </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                        type="button"
                        onClick={() => setShowRestoreModal(false)}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {submitting ? "Restoring..." : "Restore Student"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
        )}

        {/* View Detail Modal */}
        {showDetailModal && activeStudent && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{activeStudent.fullName}</h3>
                    <p className="text-xs text-slate-500 font-mono">{activeStudent.studentCode} • @{activeStudent.username}</p>
                  </div>
                  <button onClick={() => setShowDetailModal(false)} className="text-slate-400 hover:text-slate-600 text-lg">✕</button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Enrollment No</p>
                    <p className="font-semibold text-slate-800">{activeStudent.enrollmentNumber}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Course</p>
                    <p className="font-semibold text-slate-800">{activeStudent.course}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="font-semibold text-slate-800 truncate">{activeStudent.email}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Mobile</p>
                    <p className="font-semibold text-slate-800">{activeStudent.mobileNumber}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Gender</p>
                    <p className="font-semibold text-slate-800">{activeStudent.gender}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Status</p>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${STATUS_STYLE[activeStudent.status] || STATUS_STYLE.ACTIVE}`}>
                  {activeStudent.status}
                </span>
                  </div>
                  <div className="col-span-2 p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs text-slate-500">Internship Window</p>
                    <p className="font-semibold text-slate-800">{activeStudent.internshipStartDate} to {activeStudent.internshipEndDate}</p>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2">
                  {!readOnly && activeStudent.status !== "ARCHIVED" ? (
                      <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleReissueCredentials(activeStudent)}
                          className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                          title="Generate a fresh temporary password for this student"
                      >
                        {submitting ? "Reissuing..." : "Reissue Credentials"}
                      </button>
                  ) : <div />}
                  <button
                      onClick={() => setShowDetailModal(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
        )}

        {/* Guided Five-Pose Biometric Face Enrollment Modal */}
        {showEnrollModal && (
            <GuidedFaceEnrollmentModal
                isOpen={showEnrollModal}
                onClose={handleCloseEnrollModal}
                student={enrollingStudent}
                companyId={enrollingStudent?.companyId || effectiveCompanyId}
                forceReenroll={forceReenroll}
                onSuccess={handleEnrollSuccess}
            />
        )}
      </div>
  );
}
