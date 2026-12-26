// Offline renderer for the game covers. Run from the project root.
package main

import (
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"math/rand"
	"os"
	"strconv"
	"sync"
)

type V struct{ x, y, z float64 }

func (a V) add(b V) V       { return V{a.x + b.x, a.y + b.y, a.z + b.z} }
func (a V) sub(b V) V       { return V{a.x - b.x, a.y - b.y, a.z - b.z} }
func (a V) mul(t float64) V { return V{a.x * t, a.y * t, a.z * t} }
func (a V) dot(b V) float64 { return a.x*b.x + a.y*b.y + a.z*b.z }
func (a V) unit() V         { return a.mul(1 / math.Sqrt(a.dot(a)+1e-14)) }
func (a V) cross(b V) V     { return V{a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x} }
func rgb(x int) V {
	g := func(a int) float64 { v := float64(a&255) / 255; return v * v }
	return V{g(x >> 16), g(x >> 8), g(x)}
}

type H struct {
	t    float64
	n, c V
	spec float64
}
type Part struct {
	base, axis  V
	k, r, y, r1 float64
	c           V
}
type Body struct {
	p     V
	r     float64
	parts []Part
}
type Scene struct {
	wood               []Koma
	b                  []Body
	name               string
	angle, tilt, scale float64
	center             V
	bg                 V
}

var y = V{0, 1, 0}
var white = rgb(0xf4f1ed)
var dark = rgb(0x202135)

func (s *Scene) lathe(p, axis V, c V, profile ...float64) {
	body := Body{p: p, r: 0}
	for j := 0; j < len(profile)-2; j += 2 {
		r, a, b, h := profile[j], profile[j+1], profile[j+2], profile[j+3]-profile[j+1]
		if h < .000001 {
			continue
		}
		body.r = math.Max(body.r, math.Sqrt(math.Max(r*r, b*b)+math.Max(a*a, (a+h)*(a+h))))
		body.parts = append(body.parts, Part{p.add(axis.mul(a)), axis, (b - r) / h, r, h, b, c})
	}
	s.b = append(s.b, body)
}
func (s *Scene) orb(p V, r, h float64, c V) {
	var f []float64
	for j := -18; j <= 18; j++ {
		a := math.Pi * float64(j) / 36
		f = append(f, r*math.Cos(a), h*math.Sin(a))
	}
	s.lathe(p, y, c, f...)
}
func (s *Scene) hit(o, d V) H {
	a := H{t: 100}
	if d.y < 0 {
		t := -o.y / d.y
		if t > 0 {
			p := o.add(d.mul(t))
			u, v := p.x+4, p.z+4
			if s.name == "go" || s.name == "shogi" {
				a = s.woodenBoard(p, t, d)
			} else if u > 0 && u < 8 && v > 0 && v < 8 {
				c := rgb(0x17ad75)
				gap := math.Min(math.Abs(u-math.Round(u)), math.Abs(v-math.Round(v)))
				n := y
				if s.name == "chess" {
					c = rgb(0x9c87e6)
					if (int(u)+int(v))%2 == 0 {
						c = rgb(0xfff2f5)
					}
				}
				if s.name == "gomoku" {
					w := p.z + math.Sin(.6*p.x)*.022 + math.Cos(1.6*p.x+p.z*3)*.01
					c = rgb(0xffb25e).mul(1 + .04*math.Sin(w*52) + .022*math.Sin(w*241) + .04*math.Sin(w*14))
					if gap < .013 || math.Hypot(math.Abs(p.x)-2, math.Abs(p.z)-2) < .07 {
						c = rgb(0x773617)
					}
				} else if gap < .027 {
					if gap < .009 {
						c = c.mul(.42)
					} else {
						n = V{0, 1, 0}
						if math.Abs(u-math.Round(u)) < .027 {
							n.x = math.Copysign(.21, math.Round(u)-u)
						} else {
							n.z = math.Copysign(.21, math.Round(v)-v)
						}
						n = n.unit()
					}
				}
				if s.name == "reversi" && math.Hypot(math.Abs(p.x)-2, math.Abs(p.z)-2) < .05 {
					c = rgb(0x0e5140)
				}
				a = H{t, n, c, .055}
			} else {
				a = H{t + .28/-d.y, y, s.bg, .02}
			}
		}
	}
	for i := range s.wood {
		s.wood[i].hit(o, d, &a)
	}
	for i := range s.b {
		b := &s.b[i]
		v := o.sub(b.p)
		w := v.dot(d)
		if v.dot(v)-w*w > b.r*b.r || w > b.r || -w > a.t+b.r {
			continue
		}
		for j := range b.parts {
			q := &b.parts[j]
			l := o.sub(q.base)
			z := l.dot(q.axis)
			dy := d.dot(q.axis)
			if (dy >= 0 && z > q.y) || (dy < 0 && z < 0) {
				continue
			}
			r := q.r + q.k*z
			k := q.k * dy
			A := 1 - dy*dy - k*k
			B := l.dot(d) - z*dy - r*k
			C := l.dot(l) - z*z - r*r
			det := B*B - A*C
			if det < 0 {
				continue
			}
			det = math.Sqrt(det)
			for _, t := range [2]float64{(-B - det) / A, (-B + det) / A} {
				if t <= .00002 || t >= a.t {
					continue
				}
				height := z + dy*t
				if height < 0 || height > q.y {
					continue
				}
				normal := l.add(d.mul(t)).sub(q.axis.mul(height + (q.r+height*q.k)*q.k)).unit()
				if normal.dot(d) > 0 {
					normal = normal.mul(-1)
				}
				a = H{t, normal, q.c, .85}
			}
		}
	}
	return a
}
func (s *Scene) sample(o, d V, r *rand.Rand) V {
	a := s.hit(o, d)
	p := o.add(d.mul(a.t)).add(a.n.mul(.00008))
	rnd := func() V { return V{r.NormFloat64(), r.NormFloat64(), r.NormFloat64()} }
	L := V{-.64, 1, -.04}.add(rnd().mul(.21)).unit()
	bounce := s.hit(p, a.n.add(rnd().unit()).unit())
	occ := 1 - math.Exp(-bounce.t*3.4)*.92
	light := math.Max(a.n.dot(L), 0)
	if light > 0 && s.hit(p, L).t < 6 {
		light = 0
	}
	reflect := d.sub(a.n.mul(2 * d.dot(a.n)))
	spec := math.Pow(math.Max(0, reflect.dot(V{-.78, .59, -.26}.unit())), 36)*.38 +
		math.Pow(math.Max(0, reflect.dot(V{.45, .54, -.78}.unit())), 19)*.22 +
		math.Pow(math.Max(0, reflect.y), 12)*.19 + .28*math.Pow(1-math.Abs(a.n.dot(d)), 3)
	c := a.c.mul(.205*occ + .16*occ*(a.n.y+.8) + .67*light)
	c = c.add(V{.94, .94, 1}.mul(spec * a.spec * occ))
	if bounce.t < .8 {
		c = c.add(bounce.c.mul(.056 * (1 - occ)))
	}
	return c
}
func (s *Scene) chess(p, c V, t string, h float64) {
	stem := []float64{0, 0, .41, .001, .44, .036, .45, .087, .44, .12, .408, .15, .406, .20, .37, .24, .32, .265, .31, .28, .326, .312, .317, .336, .294, .352, .25, .38, .19, .52, .16, .67, .15, .83, .18, .99, .23, 1.04, .31, 1.06, .324, 1.096, .30, 1.136, .235, 1.15, .244, 1.177, .23, 1.20, 0, 1.202}
	if t == "pawn" {
		stem = []float64{0, 0, .345, .001, .365, .026, .375, .075, .364, .11, .33, .144, .31, .19, .28, .217, .22, .241, .14, .45, .166, .544, .211, .568, .236, .59, .236, .64, .15, .675, 0, .69}
		s.orb(p.add(y.mul(h*.884)), .273*h, .282*h, c)
	} else if t == "king" {
		stem = append(stem, .222, 1.203, .22, 1.29, .332, 1.66, .331, 1.704, .3, 1.74, .12, 1.774, .1, 1.82, 0, 1.827)
		s.lathe(p.add(y.mul(h*1.78)), y, c, 0, 0, .058*h, .001, .058*h, .426*h, 0, .427*h)
		v := V{.91, 0, -.415}.unit()
		s.lathe(p.add(y.mul(h*2.023)).sub(v.mul(.161*h)), v, c, 0, 0, .055*h, .001, .055*h, .32*h, 0, .321*h)
		for _, a := range []float64{-1, 1} {
			s.orb(p.add(y.mul(h*2.023)).add(v.mul(.16*h*a)), .055*h, .055*h, c)
		}
		s.orb(p.add(y.mul(h*2.20)), .058*h, .058*h, c)
	} else {
		stem = append(stem, .17, 1.202, .224, 1.33, .353, 1.56, .36, 1.64, .33, 1.67, .15, 1.68, 0, 1.69)
		for i := 0; i < 9; i++ {
			a := float64(i) * math.Pi * 2 / 9
			s.orb(p.add(V{.304 * math.Sin(a), 1.695, .304 * math.Cos(a)}.mul(h)), .055*h, .083*h, c)
		}
		s.orb(p.add(y.mul(h*1.72)), .127*h, .147*h, c)
	}
	for i := range stem {
		stem[i] *= h
	}
	s.lathe(p, y, c, stem...)
}
func (s *Scene) disc(p, axis, c V) {
	s.lathe(p, axis, c, 0, -.083, .385, -.082, .403, -.08, .423, -.066, .428, -.048, .428, .049, .423, .067, .403, .08, .385, .082, 0, .083)
}
func (s *Scene) init() {
	s.tilt = .68
	s.angle = .45
	s.scale = 5.74
	s.center = V{0, .62, -1.13}
	s.bg = rgb(0x70eac0)
	if s.name == "go" || s.name == "shogi" {
		s.japanese()
	} else if s.name == "reversi" {
		for _, pt := range [][3]int{{-2, -3, 0}, {-1, -3, 1}, {-2, -2, 1}, {-1, -2, 0}, {0, -2, 1}, {1, -2, 0}, {-2, -1, 0}, {-1, -1, 1}, {0, -1, 0}, {1, -1, 1}, {2, -1, 1}, {-1, 0, 0}, {0, 0, 1}, {1, 0, 1}, {2, 0, 0}, {0, 1, 0}, {1, 1, 0}} {
			c := white
			if pt[2] == 0 {
				c = dark
			}
			s.disc(V{float64(pt[0]) + .5, .087, float64(pt[1]) + .5}, y, c)
		}
		s.disc(V{.55, .88, -2.48}, V{.42, .71, .62}.unit(), dark)
		s.disc(V{-1.57, .66, .45}, V{-.24, .83, .51}.unit(), white)
	} else if s.name == "gomoku" {
		s.angle = -.49
		s.tilt = .71
		s.scale = 5.79
		s.bg = rgb(0xffcd90)
		s.center = V{0, .43, -.57}
		for _, pt := range [][3]int{{-2, -2, 0}, {-2, -1, 1}, {-2, 0, 0}, {-1, -1, 0}, {-1, 0, 1}, {-1, 1, 1}, {0, -2, 1}, {0, -1, 1}, {0, 0, 0}, {0, 1, 0}, {1, -2, 0}, {1, -1, 1}, {1, 0, 1}, {1, 1, 0}, {2, -1, 0}, {2, 1, 1}, {2, 2, 0}} {
			c := white
			if pt[2] == 0 {
				c = dark
			}
			s.orb(V{float64(pt[0]), .198, float64(pt[1])}, .457, .202, c)
		}
	} else {
		s.tilt = .442
		s.angle = .45
		s.center = V{0, 1.145, 0}
		s.scale = 5.5
		s.bg = rgb(0xb19bf9)
		s.chess(V{-.5, 0, -.5}, white, "king", 1.225)
		s.chess(V{.5, 0, -1.5}, dark, "queen", 1.16)
		s.chess(V{1.5, 0, .5}, dark, "pawn", 1.25)
		s.chess(V{-.5, 0, 1.5}, white, "pawn", 1.22)
		s.chess(V{-1.5, 0, .5}, dark, "pawn", 1.21)
		s.chess(V{-2.5, 0, -1.5}, white, "pawn", 1.23)
		s.chess(V{2.5, 0, -.5}, white, "pawn", 1.23)
	}
}
func (s *Scene) render(n, samples int) {
	s.init()
	h := n * 3 / 4
	img := image.NewRGBA(image.Rect(0, 0, n, h))
	d := V{-math.Sin(s.angle) * math.Cos(s.tilt), -math.Sin(s.tilt), -math.Cos(s.angle) * math.Cos(s.tilt)}
	right := d.cross(y).unit()
	up := right.cross(d)
	var wg sync.WaitGroup
	for t := 0; t < 8; t++ {
		wg.Add(1)
		go func(start int) {
			defer wg.Done()
			rng := rand.New(rand.NewSource(int64(313 + start)))
			for j := start; j < h; j += 8 {
				for i := 0; i < n; i++ {
					sum := V{}
					for k := 0; k < samples; k++ {
						u := (float64(i-n/2) + rng.Float64()) / float64(n) * s.scale
						v := (float64(h/2-j) - rng.Float64()) / float64(n) * s.scale
						ray := right.mul(u).add(up.mul(v))
						sum = sum.add(s.sample(s.center.sub(d.mul(14)), d.add(ray.mul(1./14)).unit(), rng))
					}
					channel := func(c float64) uint8 { return uint8(255 * math.Sqrt(math.Min(1, c/float64(samples)))) }
					img.SetRGBA(i, j, color.RGBA{channel(sum.x), channel(sum.y), channel(sum.z), 255})
				}
			}
		}(t)
	}
	wg.Wait()
	f, _ := os.Create("work/" + s.name + ".png")
	png.Encode(f, img)
	f.Close()
	fmt.Println(s.name)
}
func main() {
	n, _ := strconv.Atoi(os.Args[1])
	samples, _ := strconv.Atoi(os.Args[2])
	names := []string{"reversi", "chess", "gomoku", "go", "shogi"}
	if len(os.Args) > 3 {
		names = os.Args[3:]
	}
	for _, name := range names {
		s := Scene{name: name}
		s.render(n, samples)
	}
}
