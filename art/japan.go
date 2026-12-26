package main

import (
	"image"
	"image/png"
	"math"
	"os"
	"strings"
)

// Pentagonal, bevel-edged wedges. The sloping face is higher at the heel.
type Koma struct {
	p           V
	c, s, w, h  float64
	top, bottom int
	red         bool
}

var ink image.Image

func glyph(g int, x, z float64) float64 {
	if x < 0 || x >= 1 || z < 0 || z >= 1 {
		return 0
	}
	r, _, _, _ := ink.At(g*256+int(x*256), int(z*256)).RGBA()
	return float64(r) / 65535
}
func (s *Scene) piece(x, z, scale, angle float64, label string, red bool) {
	chars := "王将金飛車角行歩兵桂馬玉龍銀香"
	names := []rune(label)
	s.wood = append(s.wood, Koma{V{x, 0, z}, math.Cos(angle), math.Sin(angle), scale * .88, scale * 1.04, strings.IndexRune(chars, names[0]) / 3, strings.IndexRune(chars, names[1]) / 3, red})
}
func (k *Koma) hit(o, d V, a *H) {
	v := o.sub(k.p)
	t0 := v.dot(d)
	if v.dot(v)-t0*t0 > 1.04 || -t0 > a.t+1 {
		return
	}
	x := (v.x*k.c - v.z*k.s) / k.w
	z := (v.z*k.c + v.x*k.s) / k.h
	u := (d.x*k.c - d.z*k.s) / k.w
	r := (d.z*k.c + d.x*k.s) / k.h
	start, end := -100.0, a.t
	var normal V
	clip := func(A, B, C, K float64) bool {
		delta := A*u + B*d.y + C*r
		b := K - A*x - B*v.y - C*z
		if math.Abs(delta) < 1e-10 {
			return b >= 0
		}
		h := b / delta
		if delta > 0 {
			end = math.Min(end, h)
		} else if h > start {
			start = h
			normal = V{A / k.w, B, C / k.h}
		}
		return end > start
	}
	if !clip(0, 1, -.104, .198) || !clip(0, -1, 0, 0) || !clip(0, 0, 1, .48) {
		return
	}
	for _, sign := range []float64{-1, 1} {
		if !clip(sign, 0, -.162, .421) || !clip(.41*sign, 0, -1, .53) ||
			!clip(sign, 1, -.266, .605) || !clip(.41*sign, 1, -1.104, .714) {
			return
		}
	}
	if !clip(0, 1, .896, .657) || start < .00002 || start >= a.t {
		return
	}
	n := V{normal.x*k.c + normal.z*k.s, normal.y, normal.z*k.c - normal.x*k.s}.unit()
	x += start * u
	z += start * r
	grain := x + math.Sin(z*3+x)*.018
	color := rgb(0xffcc72).mul(.98 + .035*math.Sin(grain*115) + .017*math.Cos(grain*455))
	if n.y > .94 {
		opacity := glyph(k.top, (x/.515)+.5, (z+.362)/.425)
		if z > .041 {
			opacity = glyph(k.bottom, (x/.465)+.5, (z-.05)/.387)
		}
		black := rgb(0x2a1524)
		if k.red {
			black = rgb(0xc23026)
		}
		color = color.mul(1 - opacity).add(black.mul(opacity))
	} else if n.y < .1 {
		color = color.mul(.69)
	}
	*a = H{start, n, color, .075}
}
func (s *Scene) woodenBoard(p V, t float64, d V) H {
	isGo := s.name == "go"
	u, v := p.x+4.5, p.z+4.5
	if isGo {
		u, v = p.x+4, p.z+4
	}
	edge := 9.
	if isGo {
		edge = 8
	}
	if u < -.21 || v < -.21 || u > edge+.21 || v > edge+.21 {
		return H{t + .32/-d.y, y, s.bg, .03}
	}
	grain := p.x + .015*math.Sin(p.z*2+p.x)
	value := 1 + .022*math.Sin(grain*93) + .025*math.Cos(grain*46) + .017*math.Sin(grain*244)
	c := rgb(0xf19e59).mul(value)
	if isGo {
		c = rgb(0xffdc97).mul(value)
	}
	gap := math.Min(math.Abs(u-math.Round(u)), math.Abs(v-math.Round(v)))
	if gap < .012 && u >= -.01 && v >= -.01 && u <= edge+.01 && v <= edge+.01 {
		c = rgb(0x603927)
	}
	if isGo && (math.Abs(math.Abs(p.x)-2) < .075 && math.Abs(math.Abs(p.z)-2) < .075 || math.Hypot(p.x, p.z) < .072) {
		c = rgb(0x53301b)
	}
	return H{t, y, c, .035}
}
func (s *Scene) japanese() {
	if s.name == "shogi" {
		f, err := os.Open("work/glyphs.png")
		if err != nil {
			panic(err)
		}
		ink, err = png.Decode(f)
		if err != nil {
			panic(err)
		}
		f.Close()
		s.bg = rgb(0xfb8893)
		s.tilt = 1.01
		s.angle = -.265
		s.scale = 4.02
		s.center = V{0, .42, -3.29}
		s.piece(0, -3, 1.025, .05, "王将", false)
		s.piece(-1, -3, .94, .02, "金将", false)
		s.piece(1, -3, .91, -.04, "銀将", false)
		s.piece(-1, -2, .88, 0, "角行", false)
		s.piece(1, -2, .98, .04, "飛車", false)
		s.piece(1, -4, .78, math.Pi-.04, "歩兵", false)
		s.piece(-1, -4, .78, math.Pi+.07, "歩兵", false)
		s.piece(2, -4, .76, math.Pi+.07, "歩兵", false)
		s.piece(-2, -2, .87, .04, "桂馬", false)
		s.piece(2, -3, .87, -.01, "香車", false)
		s.piece(-2, -4, .93, math.Pi+.05, "龍王", true)
	} else {
		s.bg = rgb(0x77cfee)
		s.tilt = .826
		s.angle = .35
		s.scale = 6.32
		s.center = V{.34, .65, -2.2}
		bowl := V{1.77, 0, -3.35}
		s.lathe(bowl, y, rgb(0x19446a), 0, 0, .72, .01, .84, .045, 1.074, .25, 1.20, .53, 1.226, .78, 1.20, .99, 1.11, 1.23, 1.06, 1.28, 1.03, 1.30, .96, 1.31, .91, 1.28, .9, 1.24, 0, 1.241)
		for i := 0; i < 7; i++ {
			a := float64(i) * math.Pi * 2 / 7
			s.orb(bowl.add(V{math.Sin(a) * (.678 + .038*math.Cos(2*a)), 1.253 + .065*math.Cos(3*a), math.Cos(a) * .664}), .323, .135, white)
		}
		s.orb(bowl.add(V{.025, 1.405, -.074}), .382, .137, white)
		for _, pt := range [][3]int{{-3, -3, 0}, {-2, -3, 0}, {-1, -3, 1}, {-2, -2, 1}, {-1, -2, 0}, {0, -2, 1}, {-2, -1, 1}, {-1, -1, 1}, {0, -1, 0}, {1, -1, 0}, {2, -1, 1}, {1, 0, 0}, {2, 0, 1}, {0, 1, 0}, {3, 0, 1}} {
			color := rgb(0x162033)
			if pt[2] == 1 {
				color = white
			}
			s.orb(V{float64(pt[0]), .169, float64(pt[1])}, .46, .18, color)
		}
	}
}
