# Message to Quote

Turns a messy customer message into a quote and a time slot that a plumber can check and send.

> "hi mate, tap in kitchen leaking again, also can u look at the boiler? im in M20, home after 4 most days. Sarah"

becomes a draft for **Sarah, M20**: tap repair and boiler check, £170 to £250, at the first free time after 16:00.

![The simulator: a customer message on the left, the drafted quote and calendar on the right](docs/screenshot.png)

## Status

This is a prototype that runs in a simulator on your own computer. It reads messages with free keyword rules. It is **not yet connected** to WhatsApp or Google Calendar.

There is also code for reading messages with Claude. It passes tests that use simulated replies, but **it has not been run against the real Claude API yet**. Prices, bookings and messages are made up, and data is lost when the app stops.

## Run it

You need Node.js 22.18 or later.

```
npm install
npm start
```

Open http://localhost:4310, choose a sample message and send it.

### Optional: read messages with Claude

This part is untested with the real API. To try it:

1. Copy `.env.example` to `.env`.
2. Paste a key from the [Claude Console](https://platform.claude.com) and remove the `#` before it. Or sign in with `ant auth login` ([ant CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)).
3. Run `npm start` again.

Each message is then sent to Anthropic and billed to your account. Use made-up messages until you have a privacy notice and have checked data retention.

## How it works

1. A customer message arrives.
2. The app reads the job, postcode, name and available times.
3. It adds up prices from `data/price-book.json` and finds a free time.
4. The plumber sends, edits or rejects the draft.
5. When the customer says yes, the job goes into the calendar.

## Rules

- **Prices come only from the price book.** Work that isn't listed needs a price from the plumber.
- **The AI never sees or sets a price.** It only picks services from the list.
- **If the AI fails**, keyword rules take over and the draft says so.
- **Nothing is sent without approval.**
- **Two open drafts are never offered the same time.**
- **A gas smell gets safety advice**, not a quote.

## Accuracy

Keyword rules on the 30 made-up messages in `evals/messages.json`:

| Field | Correct |
|---|---|
| Services | 25 of 30 |
| Postcode | 29 of 30 |
| Urgency | 25 of 30 |

The rules miss meaning. For example, "the boiler is fine" still adds a boiler check. Claude has not been scored. The AI instructions were written with these messages in view, so a good score here will need checking on new messages.

```
npm test
npm run eval            # keyword rules, free
npm run eval -- --ai    # Claude, about 30 billed calls
npm run typecheck
```

## Known limits

- Bank holidays and travel time are ignored.
- The page has no login, so the server only accepts connections from your own computer.

## Next

1. Score Claude against the keyword rules
2. Connect a WhatsApp Business test number
3. Android app with a notification and a Send button
4. Google Calendar
