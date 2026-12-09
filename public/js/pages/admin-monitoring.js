function showOverview() {
    const ticket = readTicket();
    const badge = document.getElementById("row-status");
    document.getElementById("row-category").textContent = ticket.category;
    badge.textContent = ticket.status;
    badge.dataset.status = ticket.status;

    // The demo contains one ticket. Only its current status and category count as 1.
    for (const count of document.querySelectorAll("[data-status-count]")) {
        count.textContent = count.dataset.statusCount === ticket.status ? "1" : "0";
    }
    for (const count of document.querySelectorAll("[data-category-count]")) {
        count.textContent = count.dataset.categoryCount === ticket.category ? "1" : "0";
    }
}

window.addEventListener("pageshow", showOverview);
window.addEventListener("storage", showOverview);
