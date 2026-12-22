# Sidekick: what it is, and what comes next

**The one thing it has to be great at:** you press a key, say "review this", and West points at the right line, says something rude and true, and hands you the fix.

## Built

- Ctrl+Alt+W (Control+Option+W on a Mac), or West at the left edge. The phone button keeps him listening.
- One picture of the screen per question. The free AI answers in roughly 3 to 7 seconds; the marks are drawn while he talks.
- Marks land on the words the AI means. The AI alone was up to a line off, so the words are also read off the picture on the computer (Tesseract) and matched. Text it can't read keeps the AI's guess.
- Three moods. He mocks the work, never the person, and teases an AI tool only when its name is on the screen.
- Mail, calendar, note and task questions go to the existing chat, which drafts replies. Nothing is sent without a click.
- DeepSeek as a fifth own-key choice.

## Known limits

- The free AI isn't a senior engineer. On one small test file, a careful prompt found both planted bugs in 4 of 4 runs; the first wording did in 1 of 3. Fixes were sometimes incomplete. That is one file, not proof.
- Gemini's light model, with a person's own key, did better on the same file: 5 of 5 runs found both bugs with complete fixes, mostly in 1 to 3 seconds (one took 9). Worth testing as the default for paid plans.
- He sees only what is on the screen, not the whole project.
- Never tried with real people, a real microphone, a Mac or Windows. The good voice (Aura-2) and DeepSeek haven't been run.

## Next, in order

1. **Prove it (this week).** Put the server online, install it on a Mac, and give it to 10 developers. Watch, don't explain. Keep going if at least 4 use it again the next day without being asked. If they laugh once and stop, the joke was the product.
2. **Make it right more often.** Collect 30 real screenshots with known bugs and score every prompt and model against them. A better model for paid plans if the score says so.
3. **Read the file, not just the picture.** With permission, open the file or the diff that is on the screen. This is what turns a joke into a reviewer.
4. **Share a roast.** One click makes a picture of the marked-up code. It is how people hear about West.
5. **Managers and mail, only after 1 to 3 work.** Sort the inbox into "needs you", "can wait" and "ignore"; a morning list; tasks for other people. Different buyers with different needs, so it's a second product, not a feature.

## Decisions

- Gemma on Cloudflare is the default, not DeepSeek: about as cheap, already set up, and people need no key.
- The good voice is the main cost, about $0.03 per 1,000 characters. It's capped per person and for everyone; after that the computer's own voice speaks.
- Pictures, sound and answers are never stored.
