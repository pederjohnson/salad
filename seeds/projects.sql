INSERT INTO projects VALUES
('ChessBots', NULL, TRUE),
('Solis Rover Project', NULL, TRUE),
('SumoBots', NULL, TRUE),
('VEX U', NULL, TRUE),
('Plant Combat', NULL, TRUE),
('CometRX', NULL, FALSE),
('Corporate | Janta', NULL, TRUE),
('Corporate | TI', NULL, TRUE)
ON CONFLICT DO NOTHING;
