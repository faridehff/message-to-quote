# Message to Quote

Turns a messy customer message into a quote and a time slot that a plumber can check and send.

> "hi mate, tap in kitchen leaking again, also can u look at the boiler? im in M20, home after 4 most days. Sarah"

becomes a draft for **Sarah, M20**: tap repair and boiler check, £170 to £250, at the first free time after 16:00.

## Status

This is a prototype that runs in a simulator on your own computer. It is **not yet connected** to WhatsApp, Google Calendar or an AI model. Prices, bookings and messages are made up, and data is lost when the app stops.

## Run it

You need Node.js 22.18 or later.

```
npm install
npm start
```

Open http://localhost:4310, choose a sample message and send it.

## How it works

1. A customer message arrives.
2. The app reads the job, postcode, name and available times.
3. It adds up prices from `data/price-book.json` and finds a free time.
4. The plumber sends, edits or rejects the draft.
5. When the customer says yes, the job goes into the calendar.

## Rules

- **Prices come only from the price book.** Work that isn't listed needs a price from the plumber.
- **Nothing is sent without approval.**
- **Two open drafts are never offered the same time.**
- **A gas smell gets safety advice**, not a quote.

## Accuracy

Messages are currently read with keyword rules. On 30 made-up messages in `evals/messages.json`:

| Field | Correct |
|---|---|
| Services | 25 of 30 |
| Postcode | 29 of 30 |
| Urgency | 25 of 30 |

The rules miss meaning. For example, "the boiler is fine" still adds a boiler check. These scores are the baseline an AI model has to beat.

```
npm test
npm run eval
npm run typecheck
```

## Known limits

- Bank holidays and travel time are ignored.
- The page has no login, so the server only accepts connections from your own computer.

## Next

1. Read messages with an AI model and compare the scores
2. Connect a WhatsApp Business test number
3. Android app with a notification and a Send button
4. Google Calendar
