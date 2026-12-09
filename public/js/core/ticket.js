// All three pages use the same key for this one sample complaint.
const ticketKey = "mylrtTicket1042";
const sampleTicket = {
    category: "Excessive Noise",
    status: "Under Review",
    reply: "Thanks for reporting the noise. We're checking with the crew on Jalan Macalister and will update this ticket once we hear back."
};

function readTicket() {
    try {
        const saved = JSON.parse(localStorage.getItem(ticketKey));
        const categories = ["Excessive Noise", "Dust & Air Quality", "Blocked Access", "Safety Hazard"];
        const statuses = ["Submitted", "Under Review", "Resolved"];
        if (saved && categories.includes(saved.category) && statuses.includes(saved.status) && typeof saved.reply === "string") {
            return saved;
        }
    } catch {
        // A browser may block storage or contain an unreadable practice record.
    }
    return sampleTicket;
}

function saveTicket(ticket) {
    localStorage.setItem(ticketKey, JSON.stringify(ticket));
}
