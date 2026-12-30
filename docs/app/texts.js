const texts = {
  en: {
    "on": "Computer connected", "off": "Computer out of reach", "wait": "Connecting…", "offline": "Phone offline", "unlinked": "Not linked",
    "link.title": "Link your computer", "link.about": "In Task Groups on the computer, open Settings, choose Link a phone, and scan the code with the camera.",
    "first.title": "Waiting for the list…", "first.about": "The computer has to be on, at least the first time.",
    "note": "List from %1. What you do now gets to the computer as soon as it's back, with the right time.",
    "running": "RUNNING", "pending": "WAITING FOR THE COMPUTER", "stop": "Stop", "done": "Complete", "start": "Start",
    "own": "Only in Task Groups", "none": "No group", "new.task": "New task",
    "sent.start": "started %1, waiting", "sent.stop": "stopped %1, waiting", "sent.add": "added %1, waiting", "sent.status": "status picked, waiting",
    "make.wait": "being made in Jira", "make.stuck": "Jira asks for more: finish on the computer", "trouble": "Jira didn't change the status: see the computer",
    "choose": "Which status in Jira?", "more": "%1 more on the computer", "empty.title": "All done", "empty.about": "Add a task below.", "nothing": "Nothing found",
    "late": "A more recent timer was already running on the computer: it stays.", "gone": "That task is no longer open on the computer.",
    "find": "Search", "add": "+ New task", "cancel": "Cancel", "unlink": "Unlink this phone", "unlink.sure": "Tap again to unlink. %1", "unlink.lost": "What hasn't got to the computer is lost.",
    "stop.title": "What did you do?", "stop.about": "%1 · %2. It goes to Jira with the time.", "stop.skip": "No comment", "stop.save": "Save", "stop.cancel": "Cancel, keep the timer going", "comment": "Comment",
    "new.title": "New task", "new.name": "Task name", "new.group": "Group", "new.type": "Type", "new.jira": "The computer makes it in Jira.", "new.add": "Add",
    "home.about": "Put Task Groups on your Home screen, like an app.", "home.no": "Not now", "home.yes": "Add", "home.title": "Add to Home Screen", "home.ok": "Got it",
    "apple.1": "Tap Share, the square with an arrow pointing up. If you don't see it, tap the three dots first.", "apple.2": "Scroll and tap “Add to Home Screen”.", "apple.3": "Tap “Add”.",
    "menu.1": "Open the browser's menu, usually the three dots.", "menu.2": "Tap “Add to Home screen” or “Install app”.", "menu.3": "Confirm."
  },
  it: {
    "on": "Computer collegato", "off": "Computer non raggiungibile", "wait": "Mi collego…", "offline": "Telefono senza internet", "unlinked": "Non collegato",
    "link.title": "Collega il computer", "link.about": "In Task Groups sul computer apri Impostazioni, scegli Collega un telefono e inquadra il codice con la fotocamera.",
    "first.title": "Aspetto la lista…", "first.about": "Il computer deve essere acceso, almeno la prima volta.",
    "note": "Lista delle %1. Quello che fai ora arriva al computer appena si ricollega, con l'orario giusto.",
    "running": "IN CORSO", "pending": "IN ATTESA DEL COMPUTER", "stop": "Ferma", "done": "Completa", "start": "Avvia",
    "own": "Solo in Task Groups", "none": "Senza gruppo", "new.task": "Nuovo task",
    "sent.start": "avviato %1, in attesa", "sent.stop": "fermato %1, in attesa", "sent.add": "aggiunto %1, in attesa", "sent.status": "stato scelto, in attesa",
    "make.wait": "lo sto creando in Jira", "make.stuck": "Jira chiede altri dati: completalo sul computer", "trouble": "Jira non ha cambiato lo stato: guarda sul computer",
    "choose": "Quale stato in Jira?", "more": "Altri %1 sul computer", "empty.title": "Tutto fatto", "empty.about": "Aggiungi un task qui sotto.", "nothing": "Nessun risultato",
    "late": "Sul computer era già partito un timer più recente: resta quello.", "gone": "Quel task sul computer non è più aperto.",
    "find": "Cerca", "add": "+ Nuovo task", "cancel": "Annulla", "unlink": "Scollega questo telefono", "unlink.sure": "Tocca ancora per scollegare. %1", "unlink.lost": "Quello che non è arrivato al computer va perso.",
    "stop.title": "Cosa hai fatto?", "stop.about": "%1 · %2. Va su Jira con il tempo.", "stop.skip": "Senza commento", "stop.save": "Salva", "stop.cancel": "Annulla, il timer continua", "comment": "Commento",
    "new.title": "Nuovo task", "new.name": "Nome del task", "new.group": "Gruppo", "new.type": "Tipo", "new.jira": "Il computer lo crea in Jira.", "new.add": "Aggiungi",
    "home.about": "Metti Task Groups nella schermata Home, come un'app.", "home.no": "Non ora", "home.yes": "Aggiungi", "home.title": "Aggiungi alla Home", "home.ok": "Ho capito",
    "apple.1": "Tocca Condividi, il quadrato con la freccia in su. Se non lo vedi, tocca prima i tre puntini.", "apple.2": "Scorri e tocca “Aggiungi alla schermata Home”.", "apple.3": "Tocca “Aggiungi”.",
    "menu.1": "Apri il menu del browser, di solito i tre puntini.", "menu.2": "Tocca “Aggiungi a schermata Home” o “Installa app”.", "menu.3": "Conferma."
  }
}
export { texts }
export const pick = language => /^it\b/i.test(language || "") ? "it" : "en"
let own = texts.en
export function speak(language) { own = texts[pick(language)] }
export const t = (key, ...values) => values.reduce((s, v, i) => s.replace("%" + (i + 1), () => v), own[key])
