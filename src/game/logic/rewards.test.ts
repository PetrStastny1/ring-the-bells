import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buy, chestAt, dailyLevel, dailyStreak, levelCoins, openChest, winDaily, type Wallet } from './rewards.ts'

const wallet = (coins = 0): Wallet => ({ coins, owned: { domino: ['painted'], bell: ['brass'] }, skin: { domino: 'painted', bell: 'brass' } })

test('level coins: a full purse once, new stars later, a token for replays', () => {
  assert.equal(levelCoins(0, 3), 50)
  assert.equal(levelCoins(0, 1), 30)
  assert.equal(levelCoins(1, 3), 20)
  assert.equal(levelCoins(3, 3), 5)
  assert.equal(levelCoins(3, 1), 5)
})

test('chests every five levels, bigger at the end of a world, skins inside once', () => {
  assert.equal(chestAt(4, wallet()), null)
  assert.equal(chestAt(5, wallet())?.coins, 40)
  assert.equal(chestAt(10, wallet())?.coins, 60)
  assert.equal(chestAt(15, wallet())?.coins, 80)
  const end = chestAt(20, wallet())!
  assert.equal(end.world, true)
  assert.equal(end.coins, 150)
  assert.equal(end.bell, 'silver')
  const after = openChest(wallet(), end)
  assert.equal(after.coins, 150)
  assert.deepEqual(after.owned.bell, ['brass', 'silver'])
  assert.equal(chestAt(20, after)?.bell, undefined)
})

test('buying a skin takes coins, equips it, and refuses twice or when short', () => {
  assert.equal(buy(wallet(100), 'domino', 'candy'), null)
  const w = buy(wallet(500), 'domino', 'candy')!
  assert.equal(w.coins, 200)
  assert.equal(w.skin.domino, 'candy')
  assert.equal(buy(w, 'domino', 'candy'), null)
  const b = buy(wallet(300), 'bell', 'silver')!
  assert.equal(b.skin.bell, 'silver')
})

test('the daily table opens after five wins and stays behind the frontier', () => {
  assert.equal(dailyLevel(100, 4), null)
  for (let day = 0; day < 60; day++) {
    for (const reached of [5, 19, 40, 200]) {
      const i = dailyLevel(day, reached)!
      assert.ok(i >= Math.max(0, reached - 20) && i < reached, `${day} ${reached} ${i}`)
    }
  }
})

test('daily streak grows on following days, pays once a day and breaks on a gap', () => {
  let d = { day: -1, streak: 0 }
  let r = winDaily(d, 10)
  assert.equal(r.coins, 50)
  d = r.daily
  assert.equal(winDaily(d, 10).coins, 0)
  r = winDaily(d, 11)
  assert.equal(r.coins, 60)
  d = r.daily
  assert.equal(dailyStreak(d, 13), 0)
  assert.equal(winDaily(d, 13).coins, 50)
})
