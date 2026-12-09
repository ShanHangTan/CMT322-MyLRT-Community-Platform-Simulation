const form = document.getElementById("ticket-form");
const categoryField = document.getElementById("ticket-category");
const statusField = document.getElementById("ticket-status");
const replyField = document.getElementById("ticket-reply");
const message = document.getElementById("save-message");

let openedTicket;

function showTicketForm() {
    const ticket = readTicket();
    openedTicket = ticket;
    categoryField.value = ticket.category;
    statusField.value = ticket.status;
    replyField.value = ticket.reply;
    message.textContent = "";
    if (location.protocol === "file:") {
        message.textContent = "Open this page with Live Server to share saved changes with the other pages.";
    }
}

form.addEventListener("input", function () {
    message.textContent = "";
});

form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (location.protocol === "file:") {
        message.textContent = "Open this page with Live Server, then save your changes.";
        return;
    }
    // Another tab may have saved this ticket while this form was open.
    const latest = readTicket();
    if (latest.category !== openedTicket.category || latest.status !== openedTicket.status || latest.reply !== openedTicket.reply) {
        message.textContent = "Another tab changed this ticket. Copy any new reply, reload the page and review the latest values before saving.";
        return;
    }
    const ticket = {
        category: categoryField.value,
        status: statusField.value,
        reply: replyField.value.trim()
    };
    try {
        saveTicket(ticket);
        openedTicket = ticket;
        message.textContent = "Changes saved. The resident tracker now shows this update.";
    } catch {
        message.textContent = "The browser could not save your changes. Allow site storage and try again.";
    }
});

window.addEventListener("pageshow", showTicketForm);
