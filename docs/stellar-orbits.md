# Planets during stellar evolution

## Initial conditions

The [stellar inputs](stellar-parameters.md) and [evolution tracks](stellar-tracks.md) are local, including in the standalone file. The solar preview uses the osculating heliocentric elements reconstructed from Orbitona’s [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) states at JD 2461041.5 TDB. Earth and the Moon enter as one barycenter. For other systems the starting sizes, periods, eccentricities and masses come from the same [orbit fits](exoDynamics.md) as the ordinary visit. An unknown eccentricity defaults to zero. Planets with no usable orbit are omitted.

The present Sun anchors the solar calculation. For a different star the starting track uses the catalog mass as a first estimate of birth mass. Where a published age is available, we accept it if the model matches the surface properties reasonably well. Otherwise we choose a comparison point from the model. This is a heuristic for browsing plausible histories. It does not measure a star’s age.

The score uses squared natural log residuals of radius, effective temperature and remaining mass with weights 1, 9 and 16, omitting missing data. A score below 0.15 admits a dated track subject to the phase checks in `chooseTrack`. For evolved stars we also try birth masses between 1 and 1.35 times the current mass. The fallback includes a weak age preference, penalizes brief late phases, and limits the reference age to 13.8 billion years. A reference radius or temperature differing by a factor above 1.5 or 1.2 respectively triggers a warning. Model values can differ from the published star. The fit does not solve for metallicity or rotation.

## Response to stellar winds

For slow, isotropic mass loss, the two-body adiabatic solution approximately preserves eccentricity and the product of semimajor axis and gravitating mass. See [Veras et al. 2011](https://arxiv.org/abs/1107.1239). With stellar mass M, planet mass m and any fixed companion mass C inside the planetary orbit, we use

```
f = (M_ref + m + C) / (M + m + C)
a = a_ref f
P = P_ref f²
q = a (1 − e)
```

This preserves the observed reference orbit, including its period when reported separately. An unmeasured dynamical planet mass contributes zero.

### Rapid winds

If the estimated loss per orbit exceeds 10% of the remaining gravitating mass, the [rapid-wind solver](../src/engine/rapidWind.ts) takes over at the **start** of that stellar interval. The estimate uses the mass difference divided by the time between consecutive samples and the slow-wind period at the end of the interval. This numerical threshold says when to change approximations. It does not predict escape.

The initial state combines the accumulated orbital phase, scaled Kepler velocity and radial expansion from the preceding interval. The solver integrates the relative acceleration in AU and days using fourth-order Runge–Kutta steps. Stellar mass varies exponentially between samples. The gravitational parameter follows the total mass, normalized to the fitted axis and period so a disagreement between catalog quantities cannot introduce a sudden velocity change.

```
μ(t) = (2π / P_ref)² a_ref³ (M(t) + m + C) / (M_ref + m + C)
r″ = −μ(t) r / |r|³
```

Steps resolve the local gravitational, crossing and mass-loss timescales. Cached states allow jumps in either direction. Quiet gaps longer than 32 orbital periods at both ends use the slow-wind solution with the new ellipse. Once mass is constant, bound planets continue on their final Kepler orbits. Unbound planets continue moving under gravity and remain selectable, with separation and instantaneous flux in place of a closed orbit and orbit-averaged readings.

The 3D guide shows the ellipse implied by the current position, velocity and mass. Its size, eccentricity and direction can all change. For example, HR 8799 b stays bound in this model, with a final semimajor axis of about 181 AU and eccentricity of 0.018. The result depends on the assumed phase and the time resolution of the wind history. The model omits interactions between planets.

For planets around a single star we locate the first future intersection of the stellar radius and pericenter q by bisection between track samples. That event persists through subsequent contraction and cooling. It does not establish the planet's actual destruction time. Tides, wind drag, scattering, evaporation and migration could change the result. [Schröder and Smith 2008](https://arxiv.org/abs/0801.4031) and [Esseldeurs et al. 2026](https://arxiv.org/abs/2606.19575) illustrate the uncertainty for Earth. Early orbits are comparisons using present elements. We hide them during the first 10 million years of a contracting star, or until its reference age if younger. No formation simulation is implied.

In multiple systems only one star evolves at a time. The immediate companion is held fixed. We flag potential interaction where the selected star would fill its [Eggleton Roche lobe](https://doi.org/10.1086/160960) at binary pericenter, estimated using wind expansion. This is a rough limit for eccentric binaries. We stop the planet calculation there. For circumbinary planets we combine the two masses and, where both are available, luminosities at the center. There is no direct surface-contact prediction for this geometry. The model omits light from distant companions and dynamical instability in higher-order systems.

## Radiation and time

For bolometric luminosity L in solar units and a in AU, orbit-mean irradiation relative to Earth at 1 AU is `F = L / (a² √(1 − e²))`. The reported equilibrium temperature is `278.3 K × F^(1/4)` for full redistribution and zero Bond albedo. This is the temperature corresponding to the mean flux. Averaging instantaneous temperatures would give a different result on eccentric orbits. See [Méndez and Rivera-Valentín 2017](https://arxiv.org/abs/1702.07314). It does not estimate surface temperatures or habitability.

The timeline blends elapsed time with changes in log luminosity, radius and mass so even short phases can be visited. The marker on the selected face-on ellipse follows Kepler’s equation on a separate demonstration clock. One reference revolution takes nine seconds of playback and winds lengthen that period by the factor above. The other ellipses show relative sizes, with their apsides aligned for comparison. The dashed line is the selected orbit at the reference age. Very small disks and planet markers are enlarged. The star portrait uses compressed radius scaling and temperature-dependent colors. It is an illustration.

## Evolution on the simulation clock

[Satellite and planet motion in the Solar System](solarFuture.md) uses the last JPL anchor. Visits to eligible single-star systems switch to their dated tracks after 2149. We require a usable stellar mass, a compatible age of at most 13.8 Gyr and a track that passes the surface-property checks above. Multiple systems and mutual-gravity runs stay on their original orbit models. The comparison view leaves the clock alone unless the user chooses **View in simulation**.

The [wind integrator](../src/engine/windOrbit.ts) accumulates the reference-orbit time integral of `1 / f²`. Inside a stellar segment, mass varies exponentially between consecutive samples in elapsed time. Expanding the square of the total mass gives a constant plus two exponentials. Their exact integrals use `expm1` for small changes. Cached phases at the segment boundaries let the user seek in either direction. Using elapsed time divided by the final period would introduce spurious phase jumps. The last stellar state is held fixed beyond the available track, with surviving planets continuing at their final periods.

The visible disks can be enlarged, and the stellar light is color-tinted with compressed brightness. Neither affects the physical radius used for contact. The simulation illustrates a possible future. Long-term phases, tides and the loss of individual planets remain uncertain.
