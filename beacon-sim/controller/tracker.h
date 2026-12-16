#ifndef BEACON_CONTROLLER_H
#define BEACON_CONTROLLER_H
#ifdef __cplusplus
extern "C" {
#endif
/* Freestanding C99. One state per robot; zero-initialize before starting.
   u/v in pixels on 320x180 image; yaw and rate positive to the right.
   Travel is encoder displacement in metres since the previous call. */
typedef struct { float u, v, area; } Spot;
typedef struct { float blind_m; } Tracker;
typedef struct { float speed_m_s, yaw_rad_s; int phase; } Command;
Command track_beacon(Tracker *state, const Spot *spots, int count,
                     float travel, float speed_limit, float gain);
#ifdef __cplusplus
}
#endif
#endif
