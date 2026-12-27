# The Solar System in the Milky Way

Orbitona combines a measured present-day velocity with a model of the Milky Way’s gravity. Its [Galactic calculation](../src/engine/galactic.ts) has two uses. Across the planetary calendar it translates the whole Solar System through space. Over millions of years it follows the Solar System barycenter as a single point in the Galaxy. Both use the same initial state and acceleration.

## Present-day frame

Time zero is January 1, 2026 TDB. The Galactocentric axes are right-handed. The Sun starts on the negative X side of the center. Positive X points inward along the disk there, positive Y follows Galactic rotation and positive Z points north. Viewed from the north with X to the right and Y up, the orbit runs clockwise.

| Input | Adopted value | Source |
| --- | ---: | --- |
| Distance to Sagittarius A* | 8.277 kpc | [GRAVITY Collaboration, section 4](https://arxiv.org/pdf/2112.07478#page=5) |
| Height above the local midplane | 20.8 pc | [Bennett & Bovy](https://academic.oup.com/mnras/article/482/1/1417/5142313) |
| Inward velocity | 11.1 km/s | [Schönrich, Binney & Dehnen](https://arxiv.org/abs/0912.3693) |
| Apparent motion of Sagittarius A* along longitude and latitude | −6.391, −0.230 milliarcseconds/year | [Oyama et al., VERA and VLBA](https://academic.oup.com/pasj/article/76/2/163/7590550) |
| Direction of Sagittarius A* | RA 266.41679758°, Dec −29.00785482° | [ICRF3 astrometry](https://arxiv.org/abs/2212.00632) at J2015.0 propagated to J2026.0 with Oyama et al.’s equatorial rates |

The model assumes Sagittarius A* is stationary at the center and the local standard of rest has zero radial velocity. Reversing its apparent angular motion and multiplying by the distance gives the Solar System’s transverse velocity. This already includes the motion of the local standard of rest. Adding a circular speed again would double-count that motion. The projected radius is √(distance² − height²). Tilting the frame for the Sun’s height gives a velocity of approximately (11.1, 250.76, 9.00) km/s. The total is **251 km/s**, about **53 AU per Julian year**. Uncertainties in the distance, solar motion and Galactic frame dominate the last digits. The same bulk motion applies to the barycenter, with the Sun’s small barycentric motion supplied separately by the solar ephemeris.

The [Astropy Galactocentric conventions](https://docs.astropy.org/en/stable/coordinates/galactocentric.html) motivate the orientation. Orbitona aligns the sightline with the measured position of Sagittarius A*. It projects the Galactic north pole onto the local tangent plane, then tilts the disk by the solar height angle. The ICRS pole coordinates come from transforming the Galactic north pole with Astropy 8.0.3. The J2000 obliquity is 84,381.448 arcseconds. The velocity points about **61° above the ecliptic**.

`galacticToScene(v)` rotates a vector in these physical Galactocentric axes into Orbitona’s J2000 ecliptic (X, Z, −Y) scene axes. It preserves magnitude and units. For example, negate and normalize the transformed barycenter position to look toward Sagittarius A*. A sky map uses the observer’s celestial coordinates, which differ slightly from these tilted, center-based axes.

## Motion through space

For a path sample at day *t* viewed from the barycenter at day *t₀*, add `translation(t - t₀, t₀)` to the body’s barycentric position **at t**. This applies the same translation to all bodies at a given instant and preserves their separations. The drawing origin stays near the viewer to avoid subtracting two nearly equal positions tens of thousands of light-years away. The displacement calculation integrates a quadratic expansion of velocity including acceleration and its first derivative.

The expansion covers only the local track, at most one Neptune year. For dates more than 1,000 Julian years after the reference epoch the calculation centers that expansion on the integrated Galactic orbit at the selected time. Beyond one billion years it reuses the local velocity and curvature at one billion years. This limit bounds computation and gives a purely illustrative direction of travel. Sky labels and background stars retain their modern catalog directions throughout. The separate Galactic map shows one model revolution starting in 2026.

## A model of one Galactic revolution

The long-term orbit uses [Gala’s MilkyWayPotential v2 parameters](https://gala.adrian.pw/en/latest/_modules/gala/potential/potential/builtin/special.html). Its smooth axisymmetric field includes a spherical Hernquist nucleus and bulge, an NFW dark matter halo and a [three-term Miyamoto–Nagai expansion](https://arxiv.org/abs/1502.00627) of an exponential disk. The implementation uses the masses and scales of the three component potentials returned by Gala 1.13.0. One expansion coefficient is negative. Only the sum represents the disk. The circular speed near the Sun in this model is about 229 km/s. The local acceleration is about 2.06 × 10⁻¹⁰ m/s², compared with [Gaia EDR3’s astrometric estimate](https://arxiv.org/abs/2012.02036) of (2.32 ± 0.16) × 10⁻¹⁰ m/s².

`galacticOrbit(myr)` integrates the orbit in either direction up to 300 million years from the present. It returns position in kpc and velocity in km/s. A fourth-order Runge–Kutta integrator caches states every 125,000 years and takes a final fractional step for each requested time. The first full turn around the center takes about **241 million years** in this model. Radius varies from about 8.2 to 10.2 kpc and height from roughly −130 to +140 pc over that turn. The path stays open because the radial and vertical oscillations have different periods. The Galactic bar, spiral structure, encounters, external perturbers and evolution of the Galaxy are omitted. This is an illustrative orbit, with no claim to reconstruct past locations or predict precise future ones.

The three curves and the overhead path use the same 721 samples, spaced evenly in time. The map projects the orbit onto the disk. The readings use all three spatial coordinates. For each curve, Orbitona brackets events between adjacent samples, then bisects the interval using the integrated orbit.

- **Disk height** measures signed height above the model disk plane in parsecs. Positive values point north. The five rings mark changes in the sign of the height. The vertical velocity gives the direction and speed through the plane.
- **From center** measures the distance |**r**| to the Galactic center. The inward or outward component of velocity is **r**·**v** / |**r**|, positive outward. Its sign changes at two near points and one far point.
- **Orbital speed** measures |**v**|. The derivative of half the squared speed is **v**·**a**. Sign changes mark two peaks and one low. In the flattened model the acceleration need not point directly toward the center, so peak speed and minimum distance can occur at different times. At the first peak (+7.880 Myr) the Solar System is still moving inward at 0.45 km/s. The first near point follows at +8.208 Myr.

## Verification

Run `node --test tests/galactic.test.mjs`. The [reference fixtures](../tests/galactic.test.mjs) use Astropy 8.0.3 for the sky rotation and SciPy 1.18.1’s DOP853 integrator with `gala.potential.MilkyWayPotential(version="v2")` for the orbit. The independent calculation used kpc, Myr and km/s with relative tolerance 10⁻¹³ for the Galactic orbit. For the calendar comparison it integrated displacement starting at zero and added the initial position inside the acceleration function. These tests check numerical agreement for the same assumptions. Physical uncertainties are much larger.
