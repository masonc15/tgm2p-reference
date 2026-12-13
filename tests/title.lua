-- MAME 0.289. Inputs only. The checks read the game's own state without
-- writing to memory or altering the program, the clock or the random seed.
local m = manager.machine
local cpu = m.devices[":maincpu"].spaces["program"]
local scenario = assert(os.getenv("TAP_TEST"))
local fields, schedule = {}, {}
for _, port in pairs(m.ioport.ports) do
    for name, field in pairs(port.fields) do fields[name] = field end
end

local function press(at, name, duration)
    local field = assert(fields[name], name)
    local function key(frame, value)
        local events = schedule[frame] or {}
        events[#events + 1] = function() field:set_value(value) end
        schedule[frame] = events
    end
    key(at, 1)
    key(at + (duration or 3), 0)
end

local accept, down, start = "P1 Button 1", "P1 Down", "1 Player Start"
if scenario == "setup" then
    -- Service > Game Setting > Coin Mode > Free Play > Exit > Save > Exit.
    press(200, "Service Mode", 64)
    for i = 1, 3 do press(300 + 10*i, down) end
    press(343, accept)
    for i = 1, 5 do press(400 + 10*i, down) end
    press(463, "P1 Right")
    press(480, down)
    press(490, down)
    press(503, accept)
    press(525, accept)
    press(710, down)
    press(720, down)
    press(730, accept)
else
    -- Skip startup screens. Two digits per entry: player and button number.
    for i = 300, 500, 40 do press(i, accept) end
    local steps = {13,13,11,13, 21,21,23,21, 12,12,22,22, 23,11,13,23}
    if scenario == "wrong" then steps[16] = 21 end
    for i, step in ipairs(steps) do
        press(560 + 8*i, "P" .. (step // 10) .. " Button " .. (step % 10))
    end
    if scenario ~= "coin" then
        press(750, start)
        press(840, down) -- Master
        press(870, accept)
        press(970, accept)
        press(1400, "P1 " .. (scenario == "wrong" and "Up" or scenario), 10)
        press(1403, start)
    end
end

local frame, max_step = 0, 0
local p = 0x06064898
local function byte(addr) return cpu:read_u8(addr) end
local function word(addr) return cpu:read_u16(addr) end
local function finish(ok)
    print("TAP_TEST", scenario, ok and "PASS" or "FAIL",
          "coin mode", word(0x06060040), "peak step", max_step,
          "debug", byte(0x0607cf0c), "level", word(p+0x322),
          "section", word(p+0x38c), "roll", byte(p+0x338))
    m:exit()
end

local verified = true
local function check(ok, label)
    if not ok then print("Failed:", label, frame) end
    verified = verified and ok
end

title_check = emu.add_machine_frame_notifier(function()
    frame = frame + 1
    for _, event in ipairs(schedule[frame] or {}) do event() end
    if scenario == "setup" then
        if frame == 970 then finish(word(0x06060040) == 2 and word(0x06060022) == 0) end
        return
    end
    if frame >= 560 and frame <= 710 then
        max_step = math.max(max_step, byte(0x0607cf0d))
    end
    if frame == 710 then
        check(word(0x06060040) == (scenario == "coin" and 0 or 2), "coin mode")
        check(max_step == (scenario == "coin" and 0 or 15), "progress before last button")
        check(byte(0x0607cf0d) == 0, "sequence finished or reset")
        local unlock = scenario ~= "wrong" and scenario ~= "coin"
        check(byte(0x0607cf0c) == (unlock and 1 or 0), "debug flag")
        if scenario == "coin" then finish(verified) end
    elseif frame == 1390 then
        check(word(p + 0x30c) == 2 and word(p + 0x35c) == 2 and word(p + 0x322) == 0, "active Master at level zero")
    elseif frame == 1412 then
        local level = {Up=899, Left=899, Right=100, Down=0, wrong=0}
        check(word(p + 0x322) == level[scenario], "resulting level")
        if scenario == "Up" or scenario == "Left" then
            check(word(p + 0x38c) == 8, "section")
            check(byte(p + 0x338) == (scenario == "Up" and 117 or 51), "roll state")
        elseif scenario == "Down" then
            check(byte(p + 0x339) & 8 ~= 0, "gravity override")
        end
        finish(verified)
    end
end)
