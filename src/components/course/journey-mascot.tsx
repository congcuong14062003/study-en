export const mascotExpressions = {
  wave: "vẫy chào",
  read: "chăm chú đọc sách",
  celebrate: "vui mừng chiến thắng",
  think: "đang suy nghĩ",
  wink: "nháy mắt",
  encourage: "cổ vũ bạn",
  sleepy: "nghỉ ngơi",
  surprised: "ngạc nhiên",
} as const;
export type MascotPose = keyof typeof mascotExpressions;

/** Original Cú Mây artwork, shared by the roadmap and the downloadable brand kit. */
export function JourneyMascot({ pose = "wave", decorative = false }: { pose?: MascotPose; decorative?: boolean }) {
  const happy = pose === "celebrate" || pose === "encourage";
  const resting = pose === "sleepy";
  const pupilY = pose === "read" ? 82 : pose === "think" ? 71 : 77;
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 190" className={`journey-mascot pose-${pose}`} role={decorative ? undefined : "img"} aria-label={decorative ? undefined : `Mây, chú cú tím ${mascotExpressions[pose]}`} aria-hidden={decorative || undefined}>
    <ellipse className="mascot-shadow" cx="90" cy="178" rx="51" ry="8" fill="#49368d" opacity=".1" />
    <g className="mascot-body">
    {/* Round body, feathered belly and three-toed feet keep the silhouette recognisably owl. */}
    <g stroke="#49368d" strokeWidth="3.5" strokeLinejoin="round">
      <path d="M56 165L51 176Q57 181 64 176Q71 182 77 176L73 164M107 164L103 176Q110 181 116 176Q123 182 129 176L124 164" fill="#ffc768" />
      <path d="M43 104Q28 143 49 163Q63 178 90 174Q120 178 134 161Q152 139 135 104Z" fill="#8970df" />
      <path d="M60 125Q90 111 120 125L123 155Q109 172 90 169Q69 172 57 155Z" fill="#e1d5fb" stroke="none" />
    </g>
    <g fill="none" stroke="#b7a0e6" strokeWidth="3" strokeLinecap="round"><path d="M70 143L74 147L78 143M86 143L90 147L94 143M102 143L106 147L110 143M79 156L83 160L87 156M96 156L100 160L104 156" /></g>
    {/* Short feather tufts and paired facial discs; no borrowed character silhouette. */}
    <g className="mascot-head"><g transform={pose === "think" ? "rotate(-7 90 88)" : undefined}>
      <path d="M34 67Q29 40 38 22L65 38Q90 29 115 38L142 22Q151 42 146 67Q160 100 136 119Q116 133 90 127Q61 133 42 117Q20 98 34 67Z" fill="#a18ae9" stroke="#49368d" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M42 39L48 54L62 46M138 39L132 54L118 46" fill="#c6b4f4" />
      <path d="M90 60C67 35 37 51 38 79C38 108 65 119 90 109C115 119 142 108 142 79C143 51 113 35 90 60Z" fill="#fff5e7" />
      <path d="M83 42L90 37L97 42L90 49Z" fill="#ffe29a" />
      <g className="mascot-eyes">
      <g fill="white" stroke="#e3d6c6" strokeWidth="2"><circle cx="63" cy="77" r="20" /><circle cx="117" cy="77" r="20" /></g>
      {happy || resting ? <g fill="none" stroke="#38285b" strokeWidth="4.5" strokeLinecap="round"><path d={resting ? "M51 76Q63 87 75 76M105 76Q117 87 129 76" : "M51 81Q63 64 75 81M105 81Q117 64 129 81"} /></g> : <g fill="#38285b">
        <ellipse cx={pose === "think" ? 67 : 63} cy={pupilY} rx={pose === "surprised" ? 8 : 9} ry={pose === "surprised" ? 13 : 12} />
        <circle cx={pose === "think" ? 70 : 66} cy={pupilY - 4} r="3.3" fill="white" />
        {pose === "wink" ? <path d="M106 79Q117 69 128 79" fill="none" stroke="#38285b" strokeWidth="4.5" strokeLinecap="round" /> : <><ellipse cx={pose === "think" ? 121 : 117} cy={pupilY} rx={pose === "surprised" ? 8 : 9} ry={pose === "surprised" ? 13 : 12} /><circle cx={pose === "think" ? 124 : 120} cy={pupilY - 4} r="3.3" fill="white" /></>}
      </g>}
      </g>
      <g fill="none" stroke="#68509d" strokeWidth="3" strokeLinecap="round">{pose === "think" && <path d="M49 52L72 55M106 50Q117 44 129 50" />}{pose === "surprised" && <path d="M50 50Q63 41 76 50M104 50Q117 41 130 50" />}</g>
      <ellipse cx="47" cy="98" rx="9" ry="4.5" fill="#f3a9c3" /><ellipse cx="133" cy="98" rx="9" ry="4.5" fill="#f3a9c3" />
      <path d={pose === "surprised" ? "M82 98Q90 89 98 98L90 111Z" : "M80 94Q90 88 100 94L90 106Z"} fill="#ffbd59" stroke="#bf7a32" strokeWidth="2.5" strokeLinejoin="round" />
      {happy && <path d="M84 101Q90 112 96 101" fill="#bf7a32" />}
    </g></g>
    <path d="M48 117Q90 135 132 117L129 130Q90 146 51 130Z" fill="#35cfb0" stroke="#158b80" strokeWidth="3" strokeLinejoin="round" />
    <path className="mascot-scarf" d="M111 132L127 134L120 155L105 148Z" fill="#35cfb0" stroke="#158b80" strokeWidth="3" strokeLinejoin="round" />
    {/* Wings change with the expression rather than only changing the eyes. */}
    <g fill="#a18ae9" stroke="#49368d" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <g className="mascot-wing-left">{pose === "wave" || pose === "wink" || happy ? <path d="M47 127Q23 120 18 91Q8 87 10 104Q11 136 42 150Q50 143 47 127Z" /> : <path d="M44 126Q28 140 43 158Q57 153 59 136Z" />}</g>
      <g className="mascot-wing-right">{happy ? <path d="M133 127Q157 120 162 91Q172 87 170 104Q169 136 138 150Q130 143 133 127Z" /> : pose === "think" ? <path d="M136 131Q145 111 119 105Q107 108 118 119L122 145Z" /> : <path d="M136 126Q152 140 137 158Q123 153 121 136Z" />}</g>
    </g>
    {pose === "read" && <g className="mascot-book" stroke="#49368d" strokeWidth="3" strokeLinejoin="round"><path d="M50 135Q70 129 90 140Q110 129 130 135L126 164Q109 159 90 170Q72 159 54 164Z" fill="#fff5d6" /><path d="M90 140V170" fill="none" /><path d="M61 144L79 148M61 153L79 157M101 148L119 144M101 157L119 153" stroke="#c7a365" strokeWidth="2" /><path d="M48 142Q63 141 60 153Q51 160 48 150ZM132 142Q117 141 120 153Q129 160 132 150Z" fill="#a18ae9" /></g>}
    {pose === "celebrate" && <g className="mascot-sparkles" fill="#ffd464" stroke="#dba33a" strokeWidth="1.5"><path d="M18 35L22 44L32 45L24 52L26 62L18 57L10 62L12 52L4 45L14 44Z" /><path d="M159 34L162 42L171 43L164 49L166 58L159 53L152 58L154 49L147 43L156 42Z" /><path d="M54 13L58 20M127 9L123 17" stroke="#35cfb0" strokeWidth="4" strokeLinecap="round" /></g>}
    {pose === "encourage" && <path className="mascot-heart" d="M90 148C73 134 68 149 76 156L90 168L104 156C112 149 107 134 90 148Z" fill="#fb86a9" stroke="#bc4a79" strokeWidth="2.5" />}
    {pose === "think" && <g className="mascot-thought" fill="#fff5e7" stroke="#8970df" strokeWidth="2"><circle cx="149" cy="25" r="13" /><circle cx="143" cy="45" r="4" /><circle cx="137" cy="54" r="2" /><path d="M146 21Q146 16 152 18Q158 21 151 26V28M151 32V33" fill="none" stroke="#49368d" strokeWidth="2.5" strokeLinecap="round" /></g>}
    {resting && <g className="mascot-dream" fill="none" stroke="#8970df" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M148 40H158L148 52H158M160 19H173L160 33H173" /></g>}
    {pose === "surprised" && <g className="mascot-surprise" stroke="#ffbd59" strokeWidth="4" strokeLinecap="round"><path d="M12 57L20 61M160 61L168 57M90 10V20" /></g>}
    </g>
  </svg>;
}

export function JourneyChest() { return <svg viewBox="0 0 100 80" aria-hidden="true"><ellipse cx="50" cy="72" rx="40" ry="7" fill="currentColor" opacity=".1" /><path d="M16 34Q16 11 35 11H66Q85 11 85 34V62H16Z" fill="#8d75d9" stroke="#503e87" strokeWidth="4" /><path d="M16 36H85V63H16Z" fill="#6752ad" stroke="#503e87" strokeWidth="4" /><path d="M28 13V62M71 13V62" stroke="#d8c8fa" strokeWidth="8" /><path d="M41 33H60V51H41Z" fill="#ffdb76" stroke="#b78831" strokeWidth="3" /><path d="M50 38V44" stroke="#775126" strokeWidth="4" strokeLinecap="round" /></svg>; }
