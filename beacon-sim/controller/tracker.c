#include "tracker.h"

static float absf_local(float x) { return x < 0 ? -x : x; }
static float clip(float x, float lo, float hi) { return x < lo ? lo : (x > hi ? hi : x); }
/* Approximation for a positive forward coordinate; no runtime math library. */
static float bearing(float x, float y) {
    float a = absf_local(x);
    float z = a > y ? y / a : a / y;
    float angle = z * (0.78539816f + 0.273f * (1.0f - z));
    if (a > y) angle = 1.57079633f - angle;
    return x < 0 ? -angle : angle;
}

Command track_beacon(Tracker *state, const Spot *spots, int count,
                     float travel, float speed_limit, float gain) {
    Command cmd = { 0.0f, 1.85f, 0 };
    float best = 100.0f, error = 0, range = 0, area = 0;
    if (state->blind_m > 0) {
        if (travel > 0) state->blind_m -= travel;
        cmd.speed_m_s = clip(speed_limit, 0, 0.52f);
        cmd.yaw_rad_s = 0;
        cmd.phase = 3;
        return cmd;
    }
    for (int i = 0; i < count; ++i) {
        if (spots[i].area < 3) continue;
        float x = (spots[i].u - 160) / 112, y = (spots[i].v - 90) / 112;
        float forward = 0.942755f - 0.333487f * y;
        float d = 0.25f * forward / clip(0.333487f + 0.942755f * y, 0.02f, 2.0f);
        /* Ignore tiny foreground highlights before committing to a blind run. */
        if (d < .45f && spots[i].area < 18) continue;
        float e = bearing(x, forward);
        float cost = absf_local(e) + 0.12f * clip(d, 0, 6);
        if (cost < best) { best = cost; error = e; range = d; area = spots[i].area; }
    }
    if (best >= 100) return cmd;
    if (range < .35f && absf_local(error) < (area > 800 ? .26f : .15f)) state->blind_m = range + .072f;
    cmd.speed_m_s = clip(clip(1.04f * range, .43f, 2), 0, speed_limit)
                    * clip(1 - absf_local(error) * 2.8f, 0, 1);
    cmd.yaw_rad_s = clip(gain * error, -2.7f, 2.7f);
    cmd.phase = absf_local(error) > .23f ? 1 : 2;
    return cmd;
}

#ifdef __wasm__
/* Browser adapter. No imports, filesystem or host API required. */
static Tracker state;
static Spot spots[16];
static Command command;
void reset_tracker(void) { state.blind_m = 0; }
void set_spot(int i, float u, float v, float area) {
    if ((unsigned)i < 16) { spots[i].u = u; spots[i].v = v; spots[i].area = area; }
}
int control(int n, float travel, float speed, float gain) {
    command = track_beacon(&state, spots, n > 16 ? 16 : n, travel, speed, gain);
    return command.phase;
}
float speed_out(void) { return command.speed_m_s; }
float turn_out(void) { return command.yaw_rad_s; }
#endif
