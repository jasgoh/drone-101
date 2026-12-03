// Cards shown on a tab, keyed by the section slug. Edit the text here.
// "sections" is the number of lessons inside the card.
export const CARDS = {
  electronics: [
    { slug: "flight-controller", name: "Flight controller", sections: 2, sub: "The drone's computer: ports and mounting",
      body: "The flight controller reads the gyroscope hundreds of times a second and tells each ESC how fast to spin its motor.",
      lesson: "/flight-controller.html" }, // "lesson": an interactive lesson file in the public folder, opened full width
    { slug: "esc", name: "ESC", sections: 2, sub: "Speed controllers: power in, three wires out",
      body: "Each ESC takes battery power in and sends three phase wires to its motor.",
      lesson: "/esc.html" },
    { slug: "power-polarity", name: "Power and polarity", sections: 1, sub: "Battery to ESC to boards, safely",
      body: "Reversed polarity destroys electronics in a blink.",
      lesson: "/power-polarity.html" },
    { slug: "radio-antennas", name: "Radio and antennas", sections: 2, sub: "VTX, receiver, SMA vs RP-SMA",
      body: "Your radio link and video link each need the right antenna and connector.",
      lesson: "/radio-antennas.html", coverZoom: 0.95 },
    { slug: "gps-compass", name: "GPS and compass", sections: 1, sub: "Mounting, interference and wiring",
      body: "GPS and compass modules need clean mounting away from power wires.",
      lesson: "/gps-compass.html" },
  ],
  "power-airframe": [
    { slug: "motors", name: "Motors", sections: 2, sub: "KV, stator size and what they pull",
      body: "Match motor KV to your cell count and check the current draw.",
      lesson: "/motors.html" },
    { slug: "propellers", name: "Propellers", sections: 2, sub: "Size, pitch and blade count",
      body: "Prop size and pitch decide thrust, speed and how hot your motors run.",
      lesson: "/propellers.html" },
    { slug: "flight-batteries", name: "Flight batteries", sections: 2, sub: "Cells, C-rating and safe charging",
      body: "A 4S or 6S LiPo powers the whole drone. Learn the ratings and how to charge and store it safely.",
      lesson: "/flight-batteries.html", coverZoom: 0.64 },
    { slug: "carbon-fibre", name: "Carbon fibre", sections: 1, sub: "Frame plates, arms and thickness",
      body: "Carbon fibre keeps the frame light and stiff.",
      lesson: "/carbon-fibre.html", coverZoom: 0.7 },
  ],
};
