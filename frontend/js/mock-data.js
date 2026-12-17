"use strict";

// All people, venues, addresses, and contact details in this fixture are fictional sample data.
window.HBSeed = (() => {
    const demoVerifiers = {
        admin: {
            salt: "94fdca6c35ff4dc2ae7f952b83611015",
            verifier: "f22381038e2540161ee9a62b9e384f8dd8317d05169c2373316a7787294aa24d"
        },
        user: {
            salt: "58735b5c6e234fa69f588071a3bcd2ed",
            verifier: "4a1aca5dfc8cafe2d73f65aaedded88d3686780575ed7088c6317f62db098499"
        }
    };

    const ownerRecords = [
        {
            id: "owner-rec-1",
            name: "Sundaram Natarajan",
            businessName: "Cauvery Heritage Venues",
            phone: "9000010101",
            whatsapp: "9000010101",
            email: "cauvery.venues@hallbook.test",
            address: "24 Rockfort Boulevard, Thillai Nagar, Trichy",
            city: "Trichy"
        },
        {
            id: "owner-rec-2",
            name: "KavithaSubramanian",
            businessName: "Coromandel Mandapams",
            phone: "9000010102",
            whatsapp: "9000010102",
            email: "coromandel@hallbook.test",
            address: "18 Cathedral Garden Road, Mylapore, Chennai",
            city: "Chennai"
        },
        {
            id: "owner-rec-3",
            name: "Meenakshi Sundaram",
            businessName: "Vaigai Royal Hospitality",
            phone: "9000010103",
            whatsapp: "9000010103",
            email: "vaigai.royal@hallbook.test",
            address: "71 Anna Nagar Main Road, Madurai",
            city: "Madurai"
        },
        {
            id: "owner-rec-4",
            name: "Karthikeyan Velusamy",
            businessName: "Kovai Celebrations Group",
            phone: "9000010104",
            whatsapp: "9000010104",
            email: "kovai.celebrations@hallbook.test",
            address: "42 Race Course Road, Coimbatore",
            city: "Coimbatore"
        },
        {
            id: "owner-rec-5",
            name: "Rajagopalan Iyer",
            businessName: "Chola Heritage Estates",
            phone: "9000010105",
            whatsapp: "9000010105",
            email: "chola.estates@hallbook.test",
            address: "9 Medical College Road, Thanjavur",
            city: "Thanjavur"
        },
        {
            id: "owner-rec-6",
            name: "Selvakumar Moorthy",
            businessName: "Yercaud Foothills Venues",
            phone: "9000010106",
            whatsapp: "9000010106",
            email: "yercaud.venues@hallbook.test",
            address: "55 Fairlands Main Road, Salem",
            city: "Salem"
        }
    ];

    const people = [
        ["Ananya Menon", "Chennai"],
        ["Praveen Kumar", "Trichy"],
        ["Divya Lakshmi", "Madurai"],
        ["Ishaan Nair", "Coimbatore"],
        ["Harini Raghavan", "Thanjavur"],
        ["Sathish Babu", "Salem"]
    ];

    // Tuple: [ownerIndex (1-6), name, city, area, capacity, dining, ac, parking, rooms, price, featured, active, facilities, events, description]
    const venues = [
        [
            1, "Cauvery Grand Mahal", "Trichy", "Thillai Nagar", 750, 360, true, 120, 14, 92000, true, true,
            ["Bridal suite", "Centralized AC", "Mandapam stage", "Generator backup", "Catering kitchen", "Wheelchair ramp"],
            ["Marriage", "Reception", "Engagement", "Family function"],
            "A stately marriage hall in the heart of Thillai Nagar featuring granite pillared corridors, a spacious carpeted mandapam, and a separate first-floor dining hall. Designed to host grand traditional Tamil weddings and evening receptions seamlessly."
        ],
        [
            2, "The Ivory Pavilion", "Chennai", "Mylapore", 600, 300, true, 90, 12, 115000, true, true,
            ["Bridal suite", "Valet parking", "Sound system", "Stage decor lighting", "Generator backup", "Lift access"],
            ["Marriage", "Reception", "Engagement", "Corporate meeting"],
            "An airy ivory-toned pavilion near Mylapore with tall arched windows, lush verandas, and an acoustic main hall. Easily accommodates morning muhurthams followed by high-capacity buffet dining."
        ],
        [
            3, "Vaigai Palace Mandapam", "Madurai", "Anna Nagar", 850, 420, true, 140, 18, 98000, true, true,
            ["Bridal & groom suites", "Dining hall", "Power backup", "Sound system", "VIP lounge", "Accessible entrance"],
            ["Marriage", "Reception", "Engagement", "Family function"],
            "Inspired by Madurai's classic temple architecture, Vaigai Palace offers a grand column-free celebration floor, ornate wooden doors, and 18 air-conditioned guest rooms for visiting relatives."
        ],
        [
            4, "Kovai Garden Estate", "Coimbatore", "Race Course Road", 500, 260, false, 100, 10, 74000, true, true,
            ["Landscaped lawn", "Covered dining terrace", "Stage", "Catering kitchen", "Parking attendant"],
            ["Marriage", "Reception", "Birthday", "Baby shower", "Family function"],
            "Set beneath mature rain trees along Race Course Road, this estate pairs an open-air ceremony pavilion with a breezy covered dining terrace and serene stone walkways."
        ],
        [
            5, "Brihadeeswarar Heritage Hall", "Thanjavur", "Medical College Road", 550, 280, true, 85, 12, 78000, true, true,
            ["Traditional mandapam", "Bridal suite", "Dining hall", "Generator backup", "Green room"],
            ["Marriage", "Engagement", "Baby shower", "Family function"],
            "A warm heritage venue blending Thanjavur brass accents with modern cooling and seating comfort. Features an expansive banana-leaf dining hall and dedicated kitchen block."
        ],
        [
            6, "Shevaroy Crest Convention Hall", "Salem", "Fairlands", 650, 320, true, 110, 14, 82000, true, true,
            ["Centralized AC", "Projector & AV", "Stage", "Bridal suite", "Catering kitchen", "CCTV security"],
            ["Marriage", "Reception", "Corporate meeting", "Birthday"],
            "A contemporary convention and wedding venue in Fairlands offering flexible stage partitions, high ceilings, and ample on-site vehicle parking."
        ],
        [
            1, "Srirangam Lotus Courtyard", "Trichy", "Srirangam", 400, 200, false, 60, 8, 56000, false, true,
            ["Open courtyard", "Temple-style stage", "Dining wing", "Changing rooms", "Catering kitchen"],
            ["Marriage", "Engagement", "Baby shower", "Family function"],
            "Located minutes from Srirangam, this serene courtyard mandapam features terracotta verandas, shaded seating, and an adjacent traditional dining wing ideal for daytime rituals."
        ],
        [
            2, "Coromandel Bay Banquet", "Chennai", "ECR Neelankarai", 450, 240, true, 80, 9, 105000, false, true,
            ["Sea-breeze lawn", "AC banquet hall", "Bridal suite", "Sound system", "Valet parking"],
            ["Reception", "Engagement", "Birthday", "Corporate meeting"],
            "A coastal-style banquet hall along East Coast Road suited for sunset engagements, sangeet evenings, and intimate receptions with indoor-outdoor flow."
        ],
        [
            3, "Meenakshi Emerald Mahal", "Madurai", "KK Nagar", 350, 180, true, 45, 6, 54000, false, true,
            ["AC main hall", "Dining floor", "Bridal room", "Generator backup", "Stage"],
            ["Marriage", "Engagement", "Birthday", "Baby shower"],
            "A refined neighbourhood mahal in KK Nagar offering bright neutral interiors, polished stone flooring, and convenient access for local family gatherings."
        ],
        [
            4, "Nilgiri Breeze Auditorium", "Coimbatore", "RS Puram", 950, 480, true, 180, 22, 128000, false, true,
            ["Grand stage", "Centralized AC", "Valet parking", "22 guest rooms", "Catering kitchen", "Lift access"],
            ["Marriage", "Reception", "Corporate meeting", "Family function"],
            "One of RS Puram's largest wedding venues, built for multi-day ceremonies and large receptions with dual dining shifts and 22 overnight guest suites."
        ],
        [
            5, "Kaveri Pearl Mandapam", "Thanjavur", "Membalam", 300, 150, false, 35, 5, 42000, false, true,
            ["Stage", "Dining area", "Dressing rooms", "Power backup", "Catering space"],
            ["Engagement", "Birthday", "Baby shower", "Family function"],
            "An accessible, budget-friendly community hall near Membalam designed for engagements, seemantham ceremonies, and milestone family celebrations."
        ],
        [
            6, "Yercaud View Banquet House", "Salem", "Alagapuram", 250, 130, true, 0, 4, 46000, false, true,
            ["AC banquet floor", "Stage lighting", "Sound system", "Bridal suite", "Dining lounge"],
            ["Engagement", "Birthday", "Baby shower", "Corporate meeting", "Other"],
            "A compact city banquet venue with crisp contemporary lighting and an upper dining lounge, tailored for receptions, corporate dinners, and intimate ceremonies."
        ],
        [
            2, "Adyar Heritage Pavilion", "Chennai", "Adyar", 520, 250, true, 70, 10, 96000, false, false,
            ["Garden lawn", "AC hall", "Bridal suite", "Generator backup"],
            ["Marriage", "Reception", "Engagement"],
            "A heritage bungalow-style hall currently undergoing seasonal renovation before reopening for upcoming wedding bookings."
        ]
    ];

    function localDay(offset) {
        const date = new Date();
        date.setDate(date.getDate() + offset);
        const pad = value => String(value).padStart(2, "0");
        return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
    }

    function create() {
        const admin = {
            id: "admin-1",
            role: "admin",
            name: "Sriram",
            businessName: "HallBook Administration",
            city: "Chennai",
            address: "12 Cathedral Road, Chennai",
            phone: "9000000001",
            email: "admin@hallbook.test",
            ...demoVerifiers.admin
        };

        const users = people.map(([name, city], index) => ({
            id: "user-" + (index + 1),
            role: "user",
            name,
            city,
            address: (index + 6) + " Jasmine Road, " + city,
            phone: "900000020" + index,
            email: (index === 0 ? "user" : "user" + (index + 1)) + "@hallbook.test",
            ...demoVerifiers.user
        }));

        const owners = ownerRecords.map(record => ({ ...record }));

        const halls = venues.map((row, index) => {
            const [ownerIndex, name, city, area, capacity, dining, ac, parking, rooms, price, featured, active, facilities, suitableEvents, description] = row;
            const owner = owners[ownerIndex - 1];
            const imgNum = n => ((n % 9) + 1);
            const primaryImg = index === 0 ? "assets/images/hero.jpg" : `assets/images/venue-${imgNum(index)}.jpg`;
            return {
                id: String(index + 1),
                ownerRecordId: owner.id,
                ownerName: owner.name,
                businessName: owner.businessName,
                ownerPhone: owner.phone,
                ownerWhatsapp: owner.whatsapp,
                ownerEmail: owner.email,
                name,
                city,
                address: (index + 18) + " " + area + ", " + city,
                capacity,
                dining,
                ac,
                parking,
                rooms,
                price,
                description,
                facilities,
                suitableEvents,
                images: [
                    primaryImg,
                    `assets/images/venue-${imgNum(index + 1)}.jpg`,
                    `assets/images/venue-${imgNum(index + 4)}.jpg`,
                    `assets/images/venue-${imgNum(index + 7)}.jpg`
                ],
                featured,
                active,
                createdAt: localDay(-30 + index) + "T10:00"
            };
        });

        // 16 sample enquiries across Pending, Contacted, Confirmed, Rejected, Cancelled
        // Tuple: [hallNumber, userNumber, offset, status, eventType, adminResponse]
        const enquirySchedule = [
            [1, 1, 12, "Pending", "Marriage", ""],
            [2, 2, 15, "Contacted", "Reception", "Shared owner contact details. Awaiting confirmation on decoration timing."],
            [3, 3, 18, "Confirmed", "Marriage", "Confirmed with Vaigai Royal Hospitality on phone. Full day mandapam reserved."],
            [4, 4, 21, "Pending", "Engagement", ""],
            [5, 5, 24, "Confirmed", "Marriage", "Owner confirmed availability for the morning muhurtham and afternoon lunch."],
            [6, 6, 27, "Contacted", "Corporate meeting", "Hall manager will share AV setup quotation shortly."],
            [7, 1, 30, "Pending", "Baby shower", ""],
            [8, 2, 33, "Rejected", "Reception", "Hall already committed for an offline family wedding on this weekend."],
            [9, 3, 36, "Cancelled", "Birthday", "Customer cancelled enquiry due to date change."],
            [10, 4, 39, "Confirmed", "Marriage", "Confirmed with Kovai Celebrations Group. 20 guest rooms included."],
            [11, 5, 42, "Contacted", "Engagement", "Confirmed parking arrangement with owner; awaiting final guest count."],
            [12, 6, 45, "Pending", "Birthday", ""],
            [1, 2, 49, "Confirmed", "Reception", "Confirmed evening reception slot with Cauvery Heritage Venues."],
            [2, 1, 54, "Cancelled", "Engagement", "Customer selected another date."],
            [3, 4, 60, "Pending", "Family function", ""],
            [5, 1, 8, "Rejected", "Marriage", "Requested guest count exceeds available dining setup for that morning."]
        ];

        const enquiries = enquirySchedule.map(([hallNumber, userNumber, offset, status, eventType, adminResponse], index) => {
            const hall = halls[hallNumber - 1];
            const user = users[userNumber - 1];
            const day = localDay(offset);
            const morning = index % 2 === 0;
            const fullDay = status === "Confirmed" && (hallNumber === 3 || hallNumber === 5 || hallNumber === 10);
            return {
                id: "enq-" + (1001 + index),
                reference: "HB-" + (26101 + index),
                userId: user.id,
                hallId: hall.id,
                hallName: hall.name,
                name: user.name,
                email: user.email,
                phone: user.phone,
                eventType,
                start: day + (fullDay ? "T06:00" : morning ? "T08:00" : "T16:00"),
                end: fullDay ? day + "T22:00" : day + (morning ? "T13:30" : "T21:30"),
                guests: Math.min(hall.capacity, 120 + 25 * (index % 8)),
                requirements: index % 3 === 0 ? "Traditional stage floral backdrop and banana-leaf dining." : "",
                message: "Looking for venue availability and owner contact to finalize our family celebration.",
                status,
                adminResponse,
                createdAt: localDay(-14 + (index % 12)) + "T11:30"
            };
        });

        // Sample offline/manual confirmed bookings reported by hall owners
        const manualBookings = [
            {
                id: "manual-1",
                reference: "HB-OFF-901",
                hallId: "1",
                hallName: halls[0].name,
                name: "Raghavendra Rao",
                phone: "9000030301",
                eventType: "Marriage",
                start: localDay(6) + "T06:00",
                end: localDay(6) + "T21:00",
                guests: 550,
                notes: "Offline booking reported by Sundaram Natarajan.",
                source: "Manual",
                createdAt: localDay(-5) + "T09:15"
            },
            {
                id: "manual-2",
                reference: "HB-OFF-902",
                hallId: "2",
                hallName: halls[1].name,
                name: "Lakshmi Narayanan",
                phone: "9000030302",
                eventType: "Reception",
                start: localDay(10) + "T17:00",
                end: localDay(10) + "T22:30",
                guests: 420,
                notes: "Walk-in confirmation recorded by admin.",
                source: "Manual",
                createdAt: localDay(-3) + "T15:40"
            },
            {
                id: "manual-3",
                reference: "HB-OFF-903",
                hallId: "4",
                hallName: halls[3].name,
                name: "Senthil Nathan",
                phone: "9000030303",
                eventType: "Engagement",
                start: localDay(14) + "T09:00",
                end: localDay(14) + "T14:00",
                guests: 280,
                notes: "Confirmed directly with Kovai Celebrations Group.",
                source: "Manual",
                createdAt: localDay(-2) + "T12:10"
            }
        ];

        // Sample unavailable / blocked dates across halls
        const blocks = [
            {
                id: "block-1",
                hallId: "1",
                start: localDay(3) + "T00:00",
                end: localDay(4) + "T00:00",
                reason: "Mandapam polishing and lighting upgrade"
            },
            {
                id: "block-2",
                hallId: "2",
                start: localDay(5) + "T08:00",
                end: localDay(5) + "T16:00",
                reason: "AC chiller servicing"
            },
            {
                id: "block-3",
                hallId: "3",
                start: localDay(9) + "T00:00",
                end: localDay(10) + "T00:00",
                reason: "Owner reserved for private family function"
            },
            {
                id: "block-4",
                hallId: "6",
                start: localDay(11) + "T00:00",
                end: localDay(12) + "T00:00",
                reason: "Scheduled venue maintenance"
            },
            {
                id: "block-5",
                hallId: "10",
                start: localDay(16) + "T09:00",
                end: localDay(16) + "T18:00",
                reason: "Audio-visual equipment inspection"
            }
        ];

        // Sample contact messages and List Your Hall requests
        const contactMessages = [
            {
                id: "msg-1",
                type: "list-hall",
                ownerName: "Balakrishnan P",
                businessName: "Thanjavur Royal Mandapams",
                hallName: "Punnai Nallur Grand Mahal",
                location: "Thanjavur",
                phone: "9000040401",
                email: "royal.thanjavur@hallbook.test",
                subject: "List Your Hall Request: Punnai Nallur Grand Mahal",
                message: "We have a 600-seat AC wedding hall with 10 guest rooms and large parking near Mariamman Koil. Would like to list it on HallBook.",
                status: "New",
                createdAt: localDay(-2) + "T14:20"
            },
            {
                id: "msg-2",
                type: "list-hall",
                ownerName: "Muthukumar S",
                businessName: "Kongu Mahal Enterprises",
                hallName: "Perundurai Orchid Palace",
                location: "Coimbatore",
                phone: "9000040402",
                email: "kongu.mahal@hallbook.test",
                subject: "List Your Hall Request: Perundurai Orchid Palace",
                message: "Interested in publishing our renovated marriage hall and banquet lawn for the upcoming wedding season.",
                status: "Reviewed",
                createdAt: localDay(-6) + "T10:05"
            },
            {
                id: "msg-3",
                type: "general",
                ownerName: "Priyadharshini K",
                businessName: "",
                hallName: "",
                location: "Chennai",
                phone: "9000040403",
                email: "priya.k@hallbook.test",
                subject: "Question about multi-day muhurtham enquiries",
                message: "Can I submit a single enquiry covering both evening reception and next-day morning wedding ceremony?",
                status: "New",
                createdAt: localDay(-1) + "T17:45"
            }
        ];

        return {
            accounts: [admin, ...users],
            owners,
            halls,
            enquiries,
            manualBookings,
            blocks,
            contactMessages
        };
    }

    return Object.freeze({ create });
})();
