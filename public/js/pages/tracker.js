function showTicketProgress() {
    const ticket = readTicket();
    const badge = document.getElementById("ticket-status");
    badge.textContent = ticket.status;
    badge.dataset.status = ticket.status;
    document.getElementById("ticket-category").textContent = ticket.category;
    document.getElementById("ticket-reply").textContent = ticket.reply || "The project team has not posted a reply yet.";

    // Each stage up to the ticket's current stage has been reached.
    const steps = Array.from(document.querySelectorAll(".ticket-progress li"));
    const currentIndex = steps.findIndex(step => step.dataset.status === ticket.status);
    steps.forEach((step, index) => {
        step.querySelector("small").textContent = index <= currentIndex ? step.dataset.reached : "Pending.";
        if (index === currentIndex) {
            step.setAttribute("aria-current", "step");
        } else {
            step.removeAttribute("aria-current");
        }
    });
}

// Also update the tracker when the browser's Back button restores the page.
window.addEventListener("pageshow", showTicketProgress);
window.addEventListener("storage", showTicketProgress);
