# Task Groups on the phone: a trial

An experiment for [Task Groups](https://github.com/lochy54/omarchy-task-groups), with made-up tasks. It isn't part of the plugin and doesn't touch it.

`docs/` is the page the phone opens. `pc.mjs` plays the part of the plugin on the computer (Node 22 or newer, and `qrencode` for the code):

```bash
node pc.mjs       # run it
node pc.mjs qr    # make the QR code that links a phone
```

- The computer owns the list. The phone shows a copy, and sends commands with the time they were pressed.
- `helper/phone_link.py` is the part the plugin would start: it encrypts, signs and talks to the relays with only Python's own library, which Omarchy includes. `pc.mjs` just feeds it.
- Messages go through public [Nostr](https://nostr.com) relays, several at once, signed and encrypted (NIP-44) with a key that is only in the QR code. Relays see addresses, times and sizes, not the content.
- A command stays on the phone until the computer says it has it, and counts once however many times it arrives.

`docs/nostr.js` is a bundle of [nostr-tools](https://github.com/nbd-wtf/nostr-tools) (Unlicense) and [noble](https://paulmillr.com/noble/) (MIT).

## Tests

```bash
node --test test/
python3 -B -m unittest discover -s test -p '*_test.py'
```

The second runs the official [BIP-340](https://github.com/bitcoin/bips/blob/master/bip-0340/test-vectors.csv) and [NIP-44](https://github.com/paulmillr/nip44) vectors, and the helper against a relay that sends forged, changed and broken messages.
