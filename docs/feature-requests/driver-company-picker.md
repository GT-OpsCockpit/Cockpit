# The driver's Company is one of the partner companies

Status: validated by Julien (2026-12-22).

## Goal

The Company of a driver was free text, tied to nothing: the driver was missing
from the booking form when that partner was picked with "Assign to a specific
driver". Picking the company now attaches the driver to it.

## Decisions

- Left empty: an in-house driver, as before.
- Typing searches the active partner companies. Only one on the list can be
  picked: a name that is not there has to be created first with "New partner",
  and the list says so. Free text was rejected: typos, duplicates, and a driver
  attached to nobody.
- Individual partners are not listed: they are their own driver. That driver's
  Company is read-only, and follows the partner's record.
- Same field on creation and on edit; clearing it makes the driver in-house.
- A driver carrying an old free-text company keeps it until it is changed.
- No mockup: the list is the one of the booking's Partner field.
