-- ============================================================
-- FindIt UK migration (runs automatically when the backend starts)
-- You only need this file to apply the changes by hand in SSMS.
-- Safe: it never deletes data, and each part runs once (tracked in App_Migrations).
-- ============================================================
USE FindItDB;
GO
IF OBJECT_ID('App_Migrations', 'U') IS NULL
  CREATE TABLE App_Migrations (name VARCHAR(100) NOT NULL PRIMARY KEY, description NVARCHAR(400) NULL, applied_at DATETIME NOT NULL DEFAULT GETDATE());
GO

-- 2026-09-uk-001-status-ids: Align item status IDs with the Item_Statuses table (fixes found items showing as closed, wrong stats).
IF NOT EXISTS (SELECT 1 FROM App_Migrations WHERE name = '2026-09-uk-001-status-ids')
BEGIN
  BEGIN TRANSACTION;
  EXEC(N'IF NOT EXISTS (SELECT 1 FROM Item_Statuses WHERE status_id = 8)
       BEGIN
         IF OBJECTPROPERTY(OBJECT_ID(''Item_Statuses''), ''TableHasIdentity'') = 1
           EXEC(N''SET IDENTITY_INSERT Item_Statuses ON;
                  INSERT INTO Item_Statuses (status_id, status_name, applies_to, description)
                  VALUES (8, ''''matched'''', ''''found'''', ''''Found item has been matched with a lost report.'''');
                  SET IDENTITY_INSERT Item_Statuses OFF;'');
         ELSE
           INSERT INTO Item_Statuses (status_id, status_name, applies_to, description)
           VALUES (8, ''matched'', ''found'', ''Found item has been matched with a lost report.'');
       END');
  EXEC(N'IF NOT EXISTS (SELECT 1 FROM Item_Statuses WHERE status_id = 9)
       BEGIN
         IF OBJECTPROPERTY(OBJECT_ID(''Item_Statuses''), ''TableHasIdentity'') = 1
           EXEC(N''SET IDENTITY_INSERT Item_Statuses ON;
                  INSERT INTO Item_Statuses (status_id, status_name, applies_to, description)
                  VALUES (9, ''''returned'''', ''''found'''', ''''Found item has been returned to its owner.'''');
                  SET IDENTITY_INSERT Item_Statuses OFF;'');
         ELSE
           INSERT INTO Item_Statuses (status_id, status_name, applies_to, description)
           VALUES (9, ''returned'', ''found'', ''Found item has been returned to its owner.'');
       END');
  EXEC(N'DECLARE @v5 VARCHAR(50) = (SELECT status_name FROM Item_Statuses WHERE status_id = 5);
       IF @v5 = ''unclaimed''
       BEGIN
         -- Older lookup table: 1 active, 2 matched, 3 returned, 4 closed, 5 unclaimed
         UPDATE Lost_Items  SET status_id = CASE status_id WHEN 2 THEN 3 WHEN 3 THEN 4 WHEN 4 THEN 5 ELSE status_id END;
         UPDATE Found_Items SET status_id = CASE status_id WHEN 5 THEN 2 WHEN 1 THEN 2 WHEN 2 THEN 8 WHEN 3 THEN 9 WHEN 4 THEN 5 ELSE status_id END;
         UPDATE Item_Statuses SET status_name = ''unclaimed'', applies_to = ''found'', description = ''Found item reported but not yet claimed.'' WHERE status_id = 2;
         UPDATE Item_Statuses SET status_name = ''matched'',   applies_to = ''lost'',  description = ''Potential owner match found.'' WHERE status_id = 3;
         UPDATE Item_Statuses SET status_name = ''returned'',  applies_to = ''lost'',  description = ''Item successfully returned to its owner.'' WHERE status_id = 4;
       END
       ELSE
       BEGIN
         -- Current seed table, but rows were written with the old code mapping
         UPDATE li SET status_id = CASE
             WHEN li.status_id = 2 THEN 3
             WHEN li.status_id = 3 AND NOT EXISTS (
               SELECT 1 FROM Matches m WHERE m.lost_id = li.lost_id AND m.mstatus_id IN (2, 4)) THEN 4
             WHEN li.status_id = 4 THEN 5
             ELSE li.status_id END
         FROM Lost_Items li;
         UPDATE Found_Items SET status_id = CASE status_id WHEN 5 THEN 2 WHEN 1 THEN 2 WHEN 2 THEN 8 WHEN 3 THEN 9 WHEN 4 THEN 5 ELSE status_id END;
       END
       UPDATE Item_Statuses SET status_name = ''closed'', applies_to = ''both'', description = ''Report closed.'' WHERE status_id = 5;');
  INSERT INTO App_Migrations (name, description) VALUES ('2026-09-uk-001-status-ids', N'Align item status IDs with the Item_Statuses table (fixes found items showing as closed, wrong stats).');
  COMMIT;
END
GO

-- 2026-09-uk-002-unicode-postcode-completed: Unicode text columns (emoji/£ safe), optional UK postcode on locations, "completed" match status.
IF NOT EXISTS (SELECT 1 FROM App_Migrations WHERE name = '2026-09-uk-002-unicode-postcode-completed')
BEGIN
  BEGIN TRANSACTION;
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Notifications'' AND COLUMN_NAME = ''message'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Notifications ALTER COLUMN message NVARCHAR(MAX) NOT NULL');
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Lost_Items'' AND COLUMN_NAME = ''description'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Lost_Items ALTER COLUMN description NVARCHAR(MAX) NULL');
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Found_Items'' AND COLUMN_NAME = ''description'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Found_Items ALTER COLUMN description NVARCHAR(MAX) NULL');
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Claims'' AND COLUMN_NAME = ''proof_description'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Claims ALTER COLUMN proof_description NVARCHAR(MAX) NULL');
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Claims'' AND COLUMN_NAME = ''rejection_reason'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Claims ALTER COLUMN rejection_reason NVARCHAR(MAX) NULL');
  EXEC(N'IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ''Reports_Abuse'' AND COLUMN_NAME = ''description'' AND DATA_TYPE <> ''nvarchar'')
         ALTER TABLE Reports_Abuse ALTER COLUMN description NVARCHAR(MAX) NULL');
  EXEC(N'IF COL_LENGTH(''Locations'', ''postcode'') IS NULL
         ALTER TABLE Locations ADD postcode VARCHAR(10) NULL');
  EXEC(N'IF NOT EXISTS (SELECT 1 FROM Match_Statuses WHERE mstatus_id = 4)
       BEGIN
         IF OBJECTPROPERTY(OBJECT_ID(''Match_Statuses''), ''TableHasIdentity'') = 1
           EXEC(N''SET IDENTITY_INSERT Match_Statuses ON;
                  INSERT INTO Match_Statuses (mstatus_id, status_name) VALUES (4, ''''completed'''');
                  SET IDENTITY_INSERT Match_Statuses OFF;'');
         ELSE
           INSERT INTO Match_Statuses (mstatus_id, status_name) VALUES (4, ''completed'');
       END');
  INSERT INTO App_Migrations (name, description) VALUES ('2026-09-uk-002-unicode-postcode-completed', N'Unicode text columns (emoji/£ safe), optional UK postcode on locations, "completed" match status.');
  COMMIT;
END
GO
