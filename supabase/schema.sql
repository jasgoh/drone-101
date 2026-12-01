create table if not exists sections (
  id serial primary key,
  slug text unique not null,
  tab text not null,
  title text not null,
  subtitle text,
  body text,
  label text,
  items jsonb not null default '[]',
  highlight int default 0,
  position int not null
);

alter table sections enable row level security;
create policy "anyone can read sections" on sections for select using (true);

insert into sections (slug, tab, title, subtitle, body, label, items, highlight, position) values
('start-here','Start here','Start here','Welcome · Read this first','Drone 101 takes you from zero to a first hover. Work through the sections in order: learn how a quadcopter flies, meet the electronics, choose power and frame, build it, then tune it.','What you need','[{"text":"A 5-inch freestyle frame, about 250 mm","tag":"250 mm"},{"text":"4 brushless motors and 4 ESCs","tag":"2306"},{"text":"Flight controller with Betaflight","tag":"F4/F7"},{"text":"A 4S LiPo battery and a charger","tag":"1500 mAh"},{"text":"A radio transmitter and receiver","tag":"ELRS"}]',0,1),
('drone-basics','Drone Basics','Drone basics','Thrust, lift and the four axes','A quadcopter steers by changing the speed of four rotors. Two spin clockwise and two counter-clockwise, which cancels yaw. Speed up the back pair to pitch forward, the left pair to roll right, and one diagonal pair to yaw.','Control axes','[{"text":"Throttle: all four motors together","tag":"Up/Down"},{"text":"Pitch: front vs rear motors","tag":"Fwd/Back"},{"text":"Roll: left vs right motors","tag":"Left/Right"},{"text":"Yaw: CW vs CCW diagonal pairs","tag":"Rotate"}]',1,2),
('electronics','Electronics','Electronics','Brain, muscles and radio','The flight controller reads the gyroscope hundreds of times a second and tells each ESC how fast to spin its motor. The receiver passes your stick movements to the controller. Everything shares one ground.','Pin map: flight controller','[{"text":"ESC signal, motor 1 (rear right)","tag":"M1"},{"text":"ESC signal, motor 2 (front right)","tag":"M2"},{"text":"Receiver TX to FC RX","tag":"UART2"},{"text":"Buzzer and LED strip pads","tag":"BZ / LED"},{"text":"Battery voltage sense","tag":"VBAT"}]',2,3),
('power-airframe','Power & Airframe','Power & airframe','Battery, motors, props and frame','Match motor KV to cell count: a 2306 motor at 1750 KV suits 6S, 2400 KV suits 4S. Check that the ESC current rating is above what the motor draws at full throttle.','Sizing checks','[{"text":"Motor KV for a 4S battery","tag":"2400 KV"},{"text":"Prop size and pitch","tag":"5 x 4.3 in"},{"text":"Peak current per ESC","tag":"35 A"},{"text":"All-up weight target","tag":"650 g max"},{"text":"Thrust-to-weight ratio","tag":"4 : 1 min"}]',3,4),
('build-it','Build it','Build it','Solder, stack and mount','Work from the centre outward. Mount motors to the arms, solder each ESC wire, stack the flight controller on soft mounts, then add the receiver. Keep props off until the final test.','Build order','[{"text":"Mount the motors on the arms","tag":"Step 1"},{"text":"Solder ESC wires and capacitor","tag":"Step 2"},{"text":"Stack the FC and mount the camera","tag":"Step 3"},{"text":"Bind the receiver to your radio","tag":"Step 4"},{"text":"Fit props last, after the motor test","tag":"Step 5"}]',4,5),
('pid-tuning','PID tuning','PID tuning','Make it fly smooth','P pulls the drone to your command, I holds it against drift, D damps the overshoot. Raise P until you see a fast wobble, back off a little, then raise D until it clears. Change one value at a time.','Starting values: roll','[{"text":"P: responsiveness","tag":"45"},{"text":"I: drift hold","tag":"80"},{"text":"D: damping","tag":"38"},{"text":"Slow bounce after a flip","tag":"Raise D"},{"text":"Hot motors","tag":"Lower D"}]',3,6);
