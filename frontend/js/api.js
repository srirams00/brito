"use strict";

// Unified REST API client for the Python Flask + SQLite backend.
window.HBApi = (() => {
    const endpointId = id => encodeURIComponent(id);

    function handleUnauthorized() {
        const prevRole = HBStorage.getSession()?.role;
        HBStorage.setSession(null);
        const hash = location.hash.replace(/^#\/?/, "");
        if (hash.startsWith("admin/") && hash !== "admin/login") {
            location.hash = "#/admin/login?next=" + encodeURIComponent(hash);
        } else if (hash.startsWith("user/") || hash === "enquiry" || hash === "booking" || prevRole === "customer") {
            if (hash.startsWith("user/") || hash === "enquiry" || hash === "booking") {
                location.hash = "#/login?next=" + encodeURIComponent(hash);
            }
        }
    }

    async function request(path, method = "GET", data, isMultipart = false) {
        const headers = { Accept: "application/json" };
        const token = HBStorage.getToken();
        if (token) headers.Authorization = "Bearer " + token;
        if (data !== undefined && !isMultipart) {
            headers["Content-Type"] = "application/json";
        }

        let response;
        try {
            response = await fetch(HBConfig.apiBaseUrl + path, {
                method,
                headers,
                body: data === undefined ? undefined : (isMultipart ? data : JSON.stringify(data))
            });
        } catch {
            throw new Error("Unable to connect to the backend server. Please start the Python Flask server using python app.py.");
        }

        const text = response.status === 204 ? "" : await response.text();
        let payload = null;
        if (text) {
            try {
                payload = JSON.parse(text);
            } catch {
                throw new Error("The backend server returned an unreadable response.");
            }
        }

        if (response.status === 401) {
            handleUnauthorized();
        }

        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || "The backend server could not complete this request.");
        }

        return payload?.data !== undefined ? payload.data : payload;
    }

    function getSession() {
        return HBStorage.getSession()?.user || null;
    }

    async function registerUser(input) {
        const res = await request("/auth/register", "POST", input);
        return res.user;
    }

    async function loginUser(input) {
        const res = await request("/auth/login", "POST", input);
        HBStorage.setSession({ token: res.access_token, role: res.user.role, user: res.user });
        return res.user;
    }

    async function loginAdmin(input) {
        const res = await request("/auth/admin/login", "POST", input);
        HBStorage.setSession({ token: res.access_token, role: res.user.role, user: res.user });
        return res.user;
    }

    async function getMe() {
        const res = await request("/auth/me");
        const current = HBStorage.getSession();
        if (current) HBStorage.setSession({ ...current, user: res.user });
        return res.user;
    }

    async function updateProfile(input) {
        const res = await request("/auth/profile", "PUT", input);
        const current = HBStorage.getSession();
        if (current) HBStorage.setSession({ ...current, user: res.user });
        return res.user;
    }

    async function changePassword(input) {
        return request("/auth/change-password", "PUT", input);
    }

    async function logout() {
        try {
            if (HBStorage.getToken()) await request("/auth/logout", "POST");
        } finally {
            HBStorage.setSession(null);
        }
    }

    // ----------------- Public & Admin Halls -----------------

    async function getHalls(filters = {}) {
        if (filters.includeAll) {
            const res = await request("/admin/halls");
            return res.halls || [];
        }
        const params = new URLSearchParams();
        if (filters.search) params.set("search", filters.search);
        if (filters.city || filters.location) params.set("city", filters.city || filters.location);
        if (filters.capacity) params.set("capacity", String(filters.capacity));
        if (filters.minPrice) params.set("min_price", String(filters.minPrice));
        if (filters.maxPrice) params.set("max_price", String(filters.maxPrice));
        if (typeof filters.ac === "boolean") params.set("ac", filters.ac ? "AC" : "Non-AC");
        if (filters.parking) params.set("parking", "true");
        if (filters.date) params.set("start_date", filters.date);
        if (filters.eventType) params.set("event_type", filters.eventType);
        if (filters.sort) params.set("sort", filters.sort);
        const qs = params.toString();
        const res = await request("/halls" + (qs ? "?" + qs : ""));
        return res.halls || [];
    }

    async function getFeaturedHalls() {
        const res = await request("/halls/featured");
        return res.halls || [];
    }

    async function getLocations() {
        const res = await request("/halls/locations");
        return res.locations || [];
    }

    async function getHall(id, asAdmin = false) {
        const res = await request((asAdmin ? "/admin/halls/" : "/halls/") + endpointId(id));
        return res.hall;
    }

    async function getRelatedHalls(id) {
        const res = await request("/halls/" + endpointId(id) + "/related");
        return res.halls || [];
    }

    async function getAvailability(id, asAdmin = false) {
        if (asAdmin) {
            return request("/admin/availability?hall_id=" + endpointId(id));
        }
        return request("/halls/" + endpointId(id) + "/availability");
    }

    async function addHall(input) {
        const res = await request("/admin/halls", "POST", input);
        return res.hall;
    }

    async function updateHall(id, input) {
        const res = await request("/admin/halls/" + endpointId(id), "PUT", input);
        return res.hall;
    }

    async function toggleHallStatus(id, isActive) {
        const res = await request("/admin/halls/" + endpointId(id) + "/status", "PATCH", { is_active: isActive });
        return res.hall;
    }

    async function toggleHallFeatured(id, isFeatured) {
        const res = await request("/admin/halls/" + endpointId(id) + "/featured", "PATCH", { is_featured: isFeatured });
        return res.hall;
    }

    async function removeHall(id) {
        return request("/admin/halls/" + endpointId(id), "DELETE");
    }

    async function uploadHallImages(id, files) {
        const formData = new FormData();
        for (const file of files) formData.append("images", file);
        const res = await request("/admin/halls/" + endpointId(id) + "/images", "POST", formData, true);
        return res.hall;
    }

    async function deleteHallImage(id, imageId) {
        const res = await request("/admin/halls/" + endpointId(id) + "/images/" + endpointId(imageId), "DELETE");
        return res.hall;
    }

    async function setHallCoverImage(id, imageId) {
        const res = await request("/admin/halls/" + endpointId(id) + "/cover-image", "PATCH", { image_id: imageId });
        return res.hall;
    }

    // ----------------- Hall Owner Directory -----------------

    async function getOwners() {
        const res = await request("/admin/owners");
        return res.owners || [];
    }

    async function addOwner(input) {
        const res = await request("/admin/owners", "POST", input);
        return res.owner;
    }

    async function updateOwner(id, input) {
        const res = await request("/admin/owners/" + endpointId(id), "PUT", input);
        return res.owner;
    }

    async function deleteOwner(id) {
        return request("/admin/owners/" + endpointId(id), "DELETE");
    }

    // ----------------- Enquiries -----------------

    async function createEnquiry(input) {
        const res = await request("/enquiries", "POST", input);
        return res.enquiry;
    }

    async function getUserEnquiries() {
        const res = await request("/enquiries/my");
        return res.enquiries || [];
    }

    async function getUserEnquiry(id) {
        const res = await request("/enquiries/" + endpointId(id));
        return res.enquiry;
    }

    async function cancelEnquiry(id) {
        const res = await request("/enquiries/" + endpointId(id) + "/cancel", "PATCH");
        return res.enquiry;
    }

    async function getAdminEnquiries(filters = {}) {
        const params = new URLSearchParams();
        if (filters.search) params.set("search", filters.search);
        if (filters.hallId) params.set("hall_id", filters.hallId);
        if (filters.status) params.set("status", filters.status);
        if (filters.date) params.set("date", filters.date);
        const qs = params.toString();
        const res = await request("/admin/enquiries" + (qs ? "?" + qs : ""));
        return res.enquiries || [];
    }

    async function markEnquiryContacted(id, note) {
        const res = await request("/admin/enquiries/" + endpointId(id) + "/contacted", "PATCH", { admin_response: note });
        return res.enquiry;
    }

    async function rejectEnquiry(id, reason) {
        const res = await request("/admin/enquiries/" + endpointId(id) + "/reject", "PATCH", { rejection_reason: reason });
        return res.enquiry;
    }

    async function cancelAdminEnquiry(id, note) {
        const res = await request("/admin/enquiries/" + endpointId(id) + "/cancel", "PATCH", { admin_response: note });
        return res.enquiry;
    }

    async function updateEnquiryResponse(id, note) {
        const res = await request("/admin/enquiries/" + endpointId(id) + "/response", "PATCH", { admin_response: note });
        return res.enquiry;
    }

    async function confirmEnquiry(id, payload) {
        const res = await request("/admin/enquiries/" + endpointId(id) + "/confirm", "POST", payload);
        return res.booking;
    }

    // ----------------- Bookings & Availability -----------------

    async function getBookings(filters = {}) {
        const params = new URLSearchParams();
        if (filters.hallId) params.set("hall_id", filters.hallId);
        if (filters.status) params.set("status", filters.status);
        if (filters.source) params.set("source", filters.source);
        if (filters.search) params.set("search", filters.search);
        const qs = params.toString();
        const res = await request("/admin/bookings" + (qs ? "?" + qs : ""));
        return res.bookings || [];
    }

    async function createManualBooking(input) {
        const res = await request("/admin/bookings/manual", "POST", input);
        return res.booking;
    }

    async function updateBooking(id, input) {
        const res = await request("/admin/bookings/" + endpointId(id), "PUT", input);
        return res.booking;
    }

    async function cancelBooking(id) {
        const res = await request("/admin/bookings/" + endpointId(id) + "/cancel", "PATCH");
        return res.booking;
    }

    async function completeBooking(id) {
        const res = await request("/admin/bookings/" + endpointId(id) + "/complete", "PATCH");
        return res.booking;
    }

    async function blockAvailability(input) {
        const res = await request("/admin/availability/block", "POST", input);
        return res.block;
    }

    async function unblockAvailability(id) {
        return request("/admin/availability/block/" + endpointId(id), "DELETE");
    }

    // ----------------- Customers -----------------

    async function getCustomers(search = "") {
        const qs = search ? "?search=" + encodeURIComponent(search) : "";
        const res = await request("/admin/customers" + qs);
        return res.customers || [];
    }

    async function getCustomerEnquiries(customerId) {
        const res = await request("/admin/customers/" + endpointId(customerId) + "/enquiries");
        return res.enquiries || [];
    }

    async function toggleCustomerStatus(customerId, isActive) {
        const res = await request("/admin/customers/" + endpointId(customerId) + "/status", "PATCH", { is_active: isActive });
        return res.customer;
    }

    async function deleteCustomer(customerId) {
        return request("/admin/customers/" + endpointId(customerId), "DELETE");
    }

    // ----------------- Contact & List Your Hall -----------------

    async function submitContactMessage(input) {
        const path = input.type === "list-hall" ? "/contact/list-your-hall" : "/contact";
        const res = await request(path, "POST", input);
        return res.contact_message;
    }

    async function getContactMessages() {
        const res = await request("/admin/contact-messages");
        return res.messages || [];
    }

    async function updateContactMessageStatus(id, status) {
        const res = await request("/admin/contact-messages/" + endpointId(id) + "/status", "PATCH", { status });
        return res.contact_message;
    }

    async function updateContactMessageResponse(id, adminResponse) {
        const res = await request("/admin/contact-messages/" + endpointId(id) + "/response", "PATCH", { admin_response: adminResponse });
        return res.contact_message;
    }

    // ----------------- Dashboards & Reports -----------------

    async function getUserDashboard() {
        return request("/user/dashboard");
    }

    async function getAdminDashboard() {
        return request("/admin/dashboard");
    }

    async function getReports(filters = {}) {
        const params = new URLSearchParams();
        if (filters.start_date) params.set("start_date", filters.start_date);
        if (filters.end_date) params.set("end_date", filters.end_date);
        const qs = params.toString() ? "?" + params.toString() : "";

        const [overview, monthly, hallWise, locationWise, upcoming] = await Promise.all([
            request("/admin/reports/overview" + qs),
            request("/admin/reports/monthly-enquiries" + qs),
            request("/admin/reports/hall-wise" + qs),
            request("/admin/reports/location-wise"),
            request("/admin/reports/upcoming-events" + qs)
        ]);

        return {
            overview,
            monthlyEnquiries: monthly.monthly_enquiries || [],
            halls: hallWise.halls || [],
            locations: locationWise.locations || [],
            upcomingEvents: upcoming.upcoming_events || []
        };
    }

    return Object.freeze({
        getSession,
        registerUser,
        loginUser,
        loginAdmin,
        getMe,
        updateProfile,
        changePassword,
        logout,
        getHalls,
        getFeaturedHalls,
        getLocations,
        getHall,
        getRelatedHalls,
        getAvailability,
        addHall,
        updateHall,
        toggleHallStatus,
        toggleHallFeatured,
        removeHall,
        uploadHallImages,
        deleteHallImage,
        setHallCoverImage,
        getOwners,
        addOwner,
        updateOwner,
        deleteOwner,
        createEnquiry,
        getUserEnquiries,
        getUserEnquiry,
        cancelEnquiry,
        getAdminEnquiries,
        markEnquiryContacted,
        rejectEnquiry,
        cancelAdminEnquiry,
        updateEnquiryResponse,
        confirmEnquiry,
        getBookings,
        createManualBooking,
        updateBooking,
        cancelBooking,
        completeBooking,
        blockAvailability,
        unblockAvailability,
        getCustomers,
        getCustomerEnquiries,
        toggleCustomerStatus,
        deleteCustomer,
        submitContactMessage,
        getContactMessages,
        updateContactMessageStatus,
        updateContactMessageResponse,
        getUserDashboard,
        getAdminDashboard,
        getReports
    });
})();
