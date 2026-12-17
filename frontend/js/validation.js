"use strict";

window.HBValidation = (() => {
    const eventTypes = Object.freeze([
        "Marriage", "Reception", "Engagement", "Birthday", "Baby shower",
        "Corporate meeting", "Family function", "Other"
    ]);

    function required(value, label) {
        const result = String(value ?? "").trim();
        if (!result) throw new Error("Enter " + label + ".");
        return result;
    }

    function email(value) {
        const result = required(value, "an email address").toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) {
            throw new Error("Enter a valid email address.");
        }
        return result;
    }

    function normalizePhone(value) {
        const cleaned = String(value ?? "").trim().replace(/^(\+91[\s-]?)?/, "").replace(/[\s-]/g, "");
        return cleaned;
    }

    function validPhone(value) {
        return /^\d{10}$/.test(normalizePhone(value));
    }

    function phone(value) {
        const cleaned = normalizePhone(value);
        if (!/^\d{10}$/.test(cleaned)) throw new Error("Enter a valid 10-digit mobile number.");
        return cleaned;
    }

    function optionalPhone(value) {
        const trimmed = String(value ?? "").trim();
        if (!trimmed) return "";
        return phone(trimmed);
    }

    function optionalEmail(value) {
        const trimmed = String(value ?? "").trim();
        if (!trimmed) return "";
        return email(trimmed);
    }

    function number(value, label, minimum, integer = true) {
        const result = Number(required(value, label));
        if (!Number.isFinite(result) || result < minimum || (integer && !Number.isSafeInteger(result))) {
            throw new Error("Enter a valid " + label + " of at least " + minimum + ".");
        }
        return result;
    }

    function asLocalDateTime(value) {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) return null;
        // Date can silently roll an invalid February day into March.
        const pad = n => String(n).padStart(2, "0");
        const day = [parsed.getFullYear(), pad(parsed.getMonth() + 1), pad(parsed.getDate())].join("-");
        const time = pad(parsed.getHours()) + ":" + pad(parsed.getMinutes());
        return day + "T" + time === value ? parsed : null;
    }

    function period(start, end, future = true) {
        const first = asLocalDateTime(start);
        const last = asLocalDateTime(end);
        if (!first || !last) throw new Error("Choose a valid start and end date and time.");
        if (last <= first) throw new Error("The end must be after the start.");
        if (future && first.getTime() < Date.now()) throw new Error("Choose a start time in the future.");
    }

    // Endpoints are exclusive. A reservation ending at 12:00 can be followed by one starting at 12:00.
    function overlaps(start, end, otherStart, otherEnd) {
        return start < otherEnd && otherStart < end;
    }

    function estimate(price, start, end) {
        const first = asLocalDateTime(start);
        const last = asLocalDateTime(end);
        if (!first || !last || last <= first) return 0;
        const finalOccupied = new Date(last.getTime() - 1);
        const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
        return Math.round((dayNumber(finalOccupied) - dayNumber(first) + 1) * Number(price) * 100) / 100;
    }

    return Object.freeze({ eventTypes, required, email, optionalEmail, phone, optionalPhone, validPhone, number, period, overlaps, estimate });
})();
