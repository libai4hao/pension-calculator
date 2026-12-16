<template>
  <PensionCalculator />
</template>

<script>
import PensionCalculator from './components/PensionCalculator.vue'

export default {
  name: 'App',
  components: {
    PensionCalculator,
  },
}
</script>

<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: #2c3e50;
  margin: 40px 16px 80px;
}

body {
  margin: 0;
  background: #fff;
}

@media (max-width: 600px) {
  #app {
    margin: 16px 8px 48px;
  }
}
</style>
