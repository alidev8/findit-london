-- FindIt London: optional demo data.
--
-- Three demo users, nine London reports (seven open, two returned through a
-- completed match) and the notifications that go with them. Dates are relative
-- to today so the data always looks recent.
--
-- Safe to run more than once: nothing happens if the demo accounts already exist.
-- Password for every demo account: DemoPass#2026

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF EXISTS (SELECT 1 FROM Logins WHERE email LIKE '%@demo.test')
BEGIN
    PRINT 'Demo data already present, nothing to do.';
    RETURN;
END

DECLARE @hash  VARCHAR(255) = '$2b$10$HnaO5Wr.fj/4TC6hCdcqDOP1IS4lFbu7j.Xw6yk9DJSxsCndMayXW';
DECLARE @today DATE = CAST(GETDATE() AS DATE);
DECLARE @login INT, @ali INT, @sara INT, @priya INT, @admin INT;
DECLARE @loc INT, @id INT, @lostWallet INT, @foundWallet INT, @match INT;

SELECT TOP 1 @admin = u.user_id
FROM Users u JOIN Logins l ON l.login_id = u.login_id
WHERE l.email = 'admin@findit.com';

BEGIN TRANSACTION;

-- Users -------------------------------------------------------------------
INSERT INTO Logins (email, username, password, role_id) VALUES ('ali.owner@demo.test', 'ali.owner@demo.test', @hash, 1);
SET @login = SCOPE_IDENTITY();
INSERT INTO Users (login_id, first_name, last_name, city, is_active) VALUES (@login, 'Ali', 'Owner', 'Westminster', 1);
SET @ali = SCOPE_IDENTITY();
INSERT INTO User_Phone_Numbers (user_id, phone_number, is_primary) VALUES (@ali, '07700900123', 1);

INSERT INTO Logins (email, username, password, role_id) VALUES ('sara.finder@demo.test', 'sara.finder@demo.test', @hash, 1);
SET @login = SCOPE_IDENTITY();
INSERT INTO Users (login_id, first_name, last_name, city, is_active) VALUES (@login, 'Sara', 'Finder', 'Camden', 1);
SET @sara = SCOPE_IDENTITY();
INSERT INTO User_Phone_Numbers (user_id, phone_number, is_primary) VALUES (@sara, '07700900456', 1);

INSERT INTO Logins (email, username, password, role_id) VALUES ('priya.shah@demo.test', 'priya.shah@demo.test', @hash, 1);
SET @login = SCOPE_IDENTITY();
INSERT INTO Users (login_id, first_name, last_name, city, is_active) VALUES (@login, 'Priya', 'Shah', 'Islington', 1);
SET @priya = SCOPE_IDENTITY();
INSERT INTO User_Phone_Numbers (user_id, phone_number, is_primary) VALUES (@priya, '07700900789', 1);

-- Open lost reports (status 1 = active) -----------------------------------
INSERT INTO Locations (area, city, postcode) VALUES ('Borough Market, near the Stoney Street entrance', 'Southwark', 'SE1 9AH');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Lost_Items (user_id, category_id, location_id, status_id, item_name, brand, lost_date, lost_time, description, reward_offered, created_at, updated_at)
VALUES (@ali, 1, @loc, 1, 'Black Kindle Paperwhite', 'Amazon', DATEADD(day, -4, @today), '13:30',
        N'Black Kindle in a grey fabric case, name label inside the cover.', NULL, DATEADD(day, -4, GETDATE()), DATEADD(day, -4, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Lost_Item_Colors (lost_id, color) VALUES (@id, 'Black'), (@id, 'Grey');

INSERT INTO Locations (area, city, postcode) VALUES ('Hyde Park, near the Serpentine Lido', 'Westminster', 'W2 2UH');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Lost_Items (user_id, category_id, location_id, status_id, item_name, brand, lost_date, lost_time, description, reward_offered, created_at, updated_at)
VALUES (@ali, 6, @loc, 1, 'Silver Casio digital watch', 'Casio', DATEADD(day, -6, @today), '17:00',
        N'Silver digital watch with a scratched metal strap. It was a present, so it means a lot.', '£20', DATEADD(day, -6, GETDATE()), DATEADD(day, -6, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Lost_Item_Colors (lost_id, color) VALUES (@id, 'Silver');

INSERT INTO Locations (area, city, postcode) VALUES ('Bus 38 towards Victoria, near Angel', 'Islington', 'N1 9LQ');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Lost_Items (user_id, category_id, location_id, status_id, item_name, brand, lost_date, lost_time, description, reward_offered, created_at, updated_at)
VALUES (@priya, 3, @loc, 1, 'Blue Oyster card holder', NULL, DATEADD(day, -2, @today), '08:45',
        N'Navy blue card holder with an Oyster card and a library card from Hackney Library.', '£10', DATEADD(day, -2, GETDATE()), DATEADD(day, -2, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Lost_Item_Colors (lost_id, color) VALUES (@id, 'Blue');

INSERT INTO Locations (area, city, postcode) VALUES ('King''s Cross St Pancras, Western Ticket Hall', 'Camden', 'N1C 4AP');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Lost_Items (user_id, category_id, location_id, status_id, item_name, brand, lost_date, lost_time, description, reward_offered, created_at, updated_at)
VALUES (@priya, 2, @loc, 1, 'Black Herschel backpack', 'Herschel', DATEADD(day, -3, @today), '18:10',
        N'Black backpack with a laptop sleeve, a reusable water bottle and a blue notebook inside.', NULL, DATEADD(day, -3, GETDATE()), DATEADD(day, -3, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Lost_Item_Colors (lost_id, color) VALUES (@id, 'Black');

-- Open found reports (status 2 = unclaimed) -------------------------------
INSERT INTO Locations (area, city, postcode) VALUES ('Upper Street, outside the post office', 'Islington', 'N1 1RA');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Found_Items (user_id, category_id, location_id, status_id, item_name, found_date, found_time, current_storage_location, description, created_at, updated_at)
VALUES (@sara, 4, @loc, 2, 'House keys with red keyring', DATEADD(day, -1, @today), '09:20', 'With me, message to arrange',
        N'Three keys (one Yale) on a red leather keyring.', DATEADD(day, -1, GETDATE()), DATEADD(day, -1, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Found_Item_Colors (found_id, color) VALUES (@id, 'Red'), (@id, 'Silver');

INSERT INTO Locations (area, city, postcode) VALUES ('King''s Cross St Pancras, by the ticket machines', 'Camden', 'N1C 4AP');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Found_Items (user_id, category_id, location_id, status_id, item_name, brand, found_date, found_time, current_storage_location, description, created_at, updated_at)
VALUES (@sara, 2, @loc, 2, 'Black backpack', 'Herschel', DATEADD(day, -3, @today), '19:00', 'Handed to station staff',
        N'Black backpack left on the floor by the ticket machines. There is a notebook inside; describe it to claim.', DATEADD(day, -3, GETDATE()), DATEADD(day, -3, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Found_Item_Colors (found_id, color) VALUES (@id, 'Black');

INSERT INTO Locations (area, city, postcode) VALUES ('Waterloo station, near platform 12', 'Lambeth', 'SE1 8SW');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Found_Items (user_id, category_id, location_id, status_id, item_name, found_date, found_time, current_storage_location, description, created_at, updated_at)
VALUES (@priya, 5, @loc, 2, 'Navy golf umbrella', DATEADD(day, -5, @today), '07:50', 'With me',
        N'Large navy umbrella with a wooden handle, left on a bench.', DATEADD(day, -5, GETDATE()), DATEADD(day, -5, GETDATE()));
SET @id = SCOPE_IDENTITY();
INSERT INTO Found_Item_Colors (found_id, color) VALUES (@id, 'Blue');

-- A wallet that was reunited (lost 4 / found 9 = returned, match 4 = completed)
INSERT INTO Locations (area, city, postcode) VALUES ('Oxford Circus station, Victoria line', 'Westminster', 'W1B 3AG');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Lost_Items (user_id, category_id, location_id, status_id, item_name, brand, lost_date, lost_time, description, created_at, updated_at)
VALUES (@ali, 3, @loc, 4, 'Brown leather wallet', 'Fossil', DATEADD(day, -9, @today), '17:40',
        N'Brown Fossil bifold wallet with a bank card and a gym membership card.', DATEADD(day, -9, GETDATE()), DATEADD(day, -7, GETDATE()));
SET @lostWallet = SCOPE_IDENTITY();
INSERT INTO Lost_Item_Colors (lost_id, color) VALUES (@lostWallet, 'Brown');

INSERT INTO Locations (area, city, postcode) VALUES ('Regent Street, outside Hamleys', 'Westminster', 'W1B 5BT');
SET @loc = SCOPE_IDENTITY();
INSERT INTO Found_Items (user_id, category_id, location_id, status_id, item_name, brand, found_date, found_time, current_storage_location, description, created_at, updated_at)
VALUES (@sara, 3, @loc, 9, 'Brown wallet', 'Fossil', DATEADD(day, -8, @today), '10:15', 'With me',
        N'Brown leather wallet found on the pavement. Cards inside, no cash.', DATEADD(day, -8, GETDATE()), DATEADD(day, -7, GETDATE()));
SET @foundWallet = SCOPE_IDENTITY();
INSERT INTO Found_Item_Colors (found_id, color) VALUES (@foundWallet, 'Brown');

INSERT INTO Matches (lost_id, found_id, similarity_score, match_type_id, match_type, matched_by, match_date, mstatus_id, notes)
VALUES (@lostWallet, @foundWallet, 100, 1, 'auto', @admin, DATEADD(day, -8, GETDATE()), 4, N'Item returned — match completed');
SET @match = SCOPE_IDENTITY();

-- Notifications -------------------------------------------------------------
INSERT INTO Notifications (user_id, message, ntype_id, is_read, created_at, related_entity, related_id) VALUES
(@ali,  N'Good news: your "Brown leather wallet" has been matched with a found report. Contact Sara Finder at sara.finder@demo.test or 07700900456 to arrange a safe handover.', 2, 1, DATEADD(day, -8, GETDATE()), 'match', @match),
(@sara, N'The "Brown wallet" you found has been matched with its owner. Contact Ali Owner at ali.owner@demo.test or 07700900123 to arrange a safe handover.', 2, 1, DATEADD(day, -8, GETDATE()), 'match', @match),
(@ali,  N'Your "Brown leather wallet" is now marked as returned. Thanks for using FindIt London.', 1, 0, DATEADD(day, -7, GETDATE()), 'match', @match),
(@sara, N'Thank you! The "Brown wallet" is back with its owner.', 1, 0, DATEADD(day, -7, GETDATE()), 'match', @match);

IF @admin IS NOT NULL
    INSERT INTO Notifications (user_id, message, ntype_id, is_read, created_at, related_entity, related_id)
    VALUES (@admin, N'Ali Owner confirmed the handover for match #' + CAST(@match AS NVARCHAR(10)) + N' (Brown leather wallet).', 3, 1, DATEADD(day, -7, GETDATE()), 'handover', @match);

COMMIT TRANSACTION;

PRINT 'Demo data added: 3 users, 9 reports, 1 completed match.';
