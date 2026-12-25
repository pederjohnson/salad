INSERT INTO projects (name, description, active, color) VALUES
('ChessBots', NULL, TRUE, '#8a6d00'),
('Solis Rover Project', NULL, TRUE, '#c2570c'),
('SumoBots', NULL, TRUE, '#6b4f3a'),
('VEX U', NULL, TRUE, '#206694'),
('Plant Combat', NULL, TRUE, '#2f7d3b'),
('CometRX', NULL, FALSE, '#4b5563'),
('Corporate | Janta', NULL, TRUE, '#0f766e'),
('Corporate | TI', NULL, TRUE, '#7a3e9d')
ON CONFLICT DO NOTHING;
