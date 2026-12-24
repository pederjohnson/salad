-- `date` is a calendar day in the club's local time zone, like the dates in
-- `terms`. `project` is NULL for club-wide events.
--
-- Names can repeat (every "General Meeting" is its own event), so events are
-- identified by `id`.
--
-- Deleting an event deletes its reservations, but an event with attendance
-- cannot be deleted.
CREATE TABLE events (
	id          UUID     PRIMARY KEY DEFAULT gen_random_uuid(),
	name        TEXT     NOT NULL,
	date        DATE     NOT NULL,
	project     TEXT     REFERENCES projects (name) ON UPDATE CASCADE ON DELETE RESTRICT,
	qr_allowed  BOOLEAN  NOT NULL DEFAULT false -- see check_qr_allowed below
);

CREATE INDEX events_project_idx ON events (project);

-- Members who said they plan to come. Cancelling a reservation deletes its row.
-- Checking in doesn't: someone who reserved but didn't come has a reservation
-- and no attendance.
--
-- The primary key allows at most one per member per event.
CREATE TABLE reservations (
	net_id    VARCHAR(9)   NOT NULL REFERENCES members (net_id) ON UPDATE CASCADE ON DELETE RESTRICT,
	event_id  UUID         NOT NULL REFERENCES events (id) ON DELETE CASCADE,
	time      TIMESTAMPTZ  NOT NULL DEFAULT now(),
	PRIMARY KEY (event_id, net_id)
);

-- Members who came, whether or not they had a reservation.
--
-- The primary key allows at most one per member per event.
CREATE TABLE attendance (
	net_id     VARCHAR(9)   NOT NULL REFERENCES members (net_id) ON UPDATE CASCADE ON DELETE RESTRICT,
	event_id   UUID         NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
	time       TIMESTAMPTZ  NOT NULL DEFAULT now(),
	qr         BOOLEAN      NOT NULL,
	PRIMARY KEY (event_id, net_id)
);

-- The primary keys cover looking up by event; these cover looking up by member.
CREATE INDEX reservations_net_id_idx ON reservations (net_id);
CREATE INDEX attendance_net_id_idx ON attendance (net_id);

-- Rejects a QR check-in for an event that doesn't allow them. This is a trigger
-- because a CHECK constraint can't look at another table. It runs only when a
-- row is inserted, so changing `qr_allowed` later leaves past check-ins alone.
--
-- The error looks like a broken CHECK constraint named `attendance_qr_allowed`,
-- so the app can handle it like any other constraint.
CREATE FUNCTION check_qr_allowed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
	IF EXISTS (SELECT 1 FROM events WHERE id = NEW.event_id AND NOT qr_allowed) THEN
		RAISE EXCEPTION 'event % does not allow QR check-in', NEW.event_id
			USING ERRCODE = 'check_violation', CONSTRAINT = 'attendance_qr_allowed';
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER attendance_qr_allowed BEFORE INSERT ON attendance
FOR EACH ROW WHEN (NEW.qr) EXECUTE FUNCTION check_qr_allowed();
